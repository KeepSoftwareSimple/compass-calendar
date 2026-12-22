// Standalone scheduled journey. Never run it against a personal booking page.

import { chromium, devices, expect } from "@playwright/test";
import {
  createGuestInboxAccess,
  parseGuestInboxProvider,
  parseMobileHostInbox,
} from "../../packages/scripts/src/commands/booking-uptime-guest-inbox.ts";

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing setting ${key}`);
  return value;
}
const origin = required("FRONTEND_URL");
const slug = required("UPTIME_MEET_SLUG");
const guest = required("UPTIME_GUEST_EMAIL");
const calendarId = required("UPTIME_CALENDAR_ID");
const runName = `Compass uptime ${crypto.randomUUID()}`;
// Used to reconcile a partial run in the dedicated host inbox.
process.stdout.write(`Booking fixture: ${runName}\n`);
const base = new URL(origin).origin;
const mobile = process.env.UPTIME_MOBILE === "true";
if (mobile && base !== "https://staging.compasscalendar.com")
  throw new Error("Mobile fixture requires the staging-cloud origin");
if (
  ![
    "https://www.compasscalendar.com",
    "https://compasscalendar.com",
    "https://staging.compasscalendar.com",
  ].includes(base) ||
  !/^[a-z0-9-]+$/.test(slug) ||
  slug === "tyler"
)
  throw new Error("Invalid test host configuration");

async function accessToken() {
  const federatedToken = process.env.UPTIME_HOST_ACCESS_TOKEN;
  if (mobile && federatedToken) return federatedToken;
  const useDedicatedClient =
    base === "https://staging.compasscalendar.com" &&
    Boolean(
      process.env.UPTIME_HOST_GOOGLE_CLIENT_ID ||
        process.env.UPTIME_HOST_GOOGLE_CLIENT_SECRET,
    );
  const refreshToken = required("UPTIME_HOST_REFRESH_TOKEN");
  const clientId = required(
    useDedicatedClient ? "UPTIME_HOST_GOOGLE_CLIENT_ID" : "GOOGLE_CLIENT_ID",
  );
  const clientSecret = required(
    useDedicatedClient
      ? "UPTIME_HOST_GOOGLE_CLIENT_SECRET"
      : "GOOGLE_CLIENT_SECRET",
  );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Google fixture authorization failed");
  const result = (await response.json()) as { access_token: string };
  return result.access_token;
}
async function google<T>(url: URL, token: string): Promise<T> {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Fixture read returned ${r.status}`);
  return (await r.json()) as T;
}
interface FixtureEvent {
  id: string;
  status: string;
  summary: string;
  start: { dateTime?: string };
  hangoutLink?: string;
  attendees?: Array<{ email: string }>;
}
const hostToken = await accessToken();
const inboxProvider = parseGuestInboxProvider(
  process.env["UPTIME_GUEST_PROVIDER"],
);
const checkStagingResend = mobile && inboxProvider === "resend";
const hostInbox = checkStagingResend
  ? parseMobileHostInbox(process.env["UPTIME_MOBILE_HOST_EMAIL"], guest)
  : undefined;
const guestInbox = await createGuestInboxAccess(inboxProvider, {
  verifyResendBody: checkStagingResend,
});
// Probe the inbox access before generating an invitation.
await guestInbox.verifyMailbox(guest);
if (hostInbox) await guestInbox.verifyMailbox(hostInbox);
const eventsUrl = new URL(
  "https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(calendarId) +
    "/events",
);
eventsUrl.searchParams.set("q", runName);
async function matchingEvents() {
  const response = await google<{ items: FixtureEvent[] }>(
    eventsUrl,
    hostToken,
  );
  return response.items.filter(
    (e) => e.status !== "cancelled" && e.summary?.includes(runName),
  );
}
await matchingEvents();
if (process.env.UPTIME_VERIFY_ONLY === "true") {
  process.stdout.write(
    hostInbox
      ? "Calendar and both fixture inbox probes passed; no booking made.\n"
      : "Calendar and guest inbox access verified; no booking made.\n",
  );
  process.exit(0);
}
const browser = await chromium.launch();
const page = await browser.newPage({
  ...(mobile ? devices["Pixel 7"] : {}),
  timezoneId: "UTC",
  locale: "en-US",
});
page.setDefaultTimeout(20_000);
await page.route("https://c.compasscalendar.com/**", (route) => route.abort());
const poll = { timeout: 90_000, intervals: [1000, 3000, 5000] };
let phase = "open public guest page";
let cancelUrl: URL | undefined;
let cancelled = false;
let failure: string | undefined;
try {
  await page.goto(new URL(`/meet/${slug}?tz=UTC`, base).href);
  const actualOrigin = new URL(page.url()).origin;
  const allowedOrigin =
    base === "https://compasscalendar.com"
      ? "https://www.compasscalendar.com"
      : base;
  if (actualOrigin !== allowedOrigin) throw new Error("Unexpected redirect");
  async function slots(start: Date, end: Date) {
    const url = new URL(`/api/booking/pages/${slug}/slots`, actualOrigin);
    url.search = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone: "UTC",
    }).toString();
    const r = await page.request.get(url.href);
    if (!r.ok()) throw new Error("Slots request failed");
    return (
      (await r.json()) as {
        slots: Array<{ slotStart: string; slotEnd: string }>;
      }
    ).slots;
  }
  async function slotIsAvailable(slotStart: string) {
    const start = Date.parse(slotStart);
    return (await slots(new Date(start), new Date(start + 86400_000))).some(
      (slot) => Date.parse(slot.slotStart) === start,
    );
  }
  const start = new Date(Date.now() + 24 * 3600_000);
  const available = await slots(start, new Date(+start + 7 * 86400_000));
  if (available.length < 2)
    throw new Error("Test host needs two available times");
  const first = available[0].slotStart;
  const second = available.find(
    (slot) => Date.parse(slot.slotStart) >= Date.parse(available[0].slotEnd),
  )?.slotStart;
  if (!second) throw new Error("Test host needs a second nonoverlapping time");
  const firstDay = new Date(first).toISOString().slice(0, 10);
  await page.goto(
    `${actualOrigin}/meet/${slug}?tz=UTC&month=${firstDay.slice(0, 7)}&date=${firstDay}`,
  );
  const timeFormat = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
  await page
    .getByRole("region", { name: "Pick a time" })
    .getByText(timeFormat.format(new Date(first)), { exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill(runName);
  await page.getByLabel("Email", { exact: true }).fill(guest);
  phase = "confirm the booking";
  const [reservation] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname ===
          `/api/booking/pages/${slug}/reservations` &&
        r.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Confirm meeting" }).click(),
  ]);
  if (!reservation.ok()) throw new Error("Reservation failed");
  const created = (await reservation.json()) as {
    cancelUrl: string;
    rescheduleUrl: string;
    reservationId: string;
  };
  const trustedLink = (raw: string, purpose: string) => {
    const url = new URL(raw);
    if (
      url.origin !== actualOrigin &&
      !(
        actualOrigin === "https://www.compasscalendar.com" &&
        url.origin === "https://compasscalendar.com"
      )
    )
      throw new Error("Unrecognized booking origin");
    if (
      url.pathname !== `/meet/${purpose}/${created.reservationId}` ||
      !url.searchParams.get("token")
    )
      throw new Error("Invalid reservation link");
    return new URL(url.pathname + url.search, actualOrigin);
  };
  cancelUrl = trustedLink(created.cancelUrl, "cancel");
  await expect(
    page.getByRole("heading", { name: /You're meeting with/i }),
  ).toBeVisible();
  phase = "verify host event and guest invitation";
  await expect.poll(async () => (await matchingEvents()).length, poll).toBe(1);
  const [event] = await matchingEvents();
  if (
    Date.parse(event.start.dateTime ?? "") !== Date.parse(first) ||
    !event.hangoutLink?.startsWith("https://meet.google.com/") ||
    !event.attendees?.some((a) => a.email.toLowerCase() === guest.toLowerCase())
  )
    throw new Error("Host event mismatch");
  await expect
    .poll(() => guestInbox.countInvitationMessages(runName), poll)
    .toBeGreaterThan(0);
  phase = "verify the booked slot is blocked";
  await expect.poll(() => slotIsAvailable(first), poll).toBe(false);
  phase = "reschedule and verify the host event";
  const moveUrl = trustedLink(created.rescheduleUrl, "reschedule");
  const secondDay = new Date(second).toISOString().slice(0, 10);
  moveUrl.searchParams.set("date", secondDay);
  moveUrl.searchParams.set("month", secondDay.slice(0, 7));
  moveUrl.searchParams.set("tz", "UTC");
  await page.goto(moveUrl.href);
  await page
    .getByRole("region", { name: "Pick a time" })
    .getByText(timeFormat.format(new Date(second)), { exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /You're meeting with/i }),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await matchingEvents()).map((e) => ({
          id: e.id,
          startsAt: Date.parse(e.start.dateTime ?? ""),
        })),
      poll,
    )
    .toEqual([{ id: event.id, startsAt: Date.parse(second) }]);
  phase = "verify the moved booking releases only its original slot";
  await expect
    .poll(
      () => Promise.all([slotIsAvailable(first), slotIsAvailable(second)]),
      poll,
    )
    .toEqual([true, false]);
  phase = "cancel and verify calendar and slot recovery";
  await page.goto(cancelUrl.href);
  await page
    .getByRole("button", { name: "Cancel this meeting", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Meeting canceled" }),
  ).toBeVisible();
  cancelled = true;
  await expect.poll(async () => (await matchingEvents()).length, poll).toBe(0);
  await expect.poll(() => slotIsAvailable(second), poll).toBe(true);
} catch {
  failure = `Booking journey failed at ${phase}. Fixture identifier: ${runName}`;
} finally {
  try {
    if (cancelUrl && !cancelled) {
      // Only the reservation created by this run has this capability URL.
      const response = await page.request.post(
        new URL(
          "/api/booking/reservations/" +
            cancelUrl.pathname.split("/").pop() +
            "/cancel",
          cancelUrl.origin,
        ).href,
        {
          data: { token: cancelUrl.searchParams.get("token") },
          timeout: 15_000,
        },
      );
      if (!response.ok())
        failure = `${failure ?? ""} Cleanup failed for ${runName}`;
      else
        await expect
          .poll(async () => (await matchingEvents()).length, poll)
          .toBe(0);
    }
  } catch {
    failure = `${failure ?? ""} Cleanup request failed for ${runName}`;
  } finally {
    await browser.close();
  }
}

if (failure) throw new Error(failure);
