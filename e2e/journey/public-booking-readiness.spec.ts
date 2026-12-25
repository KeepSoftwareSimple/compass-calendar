import { expect, type Response, test } from "@playwright/test";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

type Sample = { status: number; json: unknown };
type ProbeOutcome =
  | "available"
  | "empty"
  | "fixture-missing-or-disabled"
  | "fixture-paused"
  | "profile-request-error"
  | "profile-invalid"
  | "slots-request-error"
  | "slots-invalid";

const successful = (status: number) => status >= 200 && status < 300;

const object = (value: unknown): Record<string, unknown> | null =>
  value != null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function validSlot(value: unknown): boolean {
  const slot = object(value);
  if (
    typeof slot?.["slotStart"] !== "string" ||
    typeof slot?.["slotEnd"] !== "string"
  ) {
    return false;
  }
  const start = Date.parse(slot["slotStart"]);
  const end = Date.parse(slot["slotEnd"]);
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
}

// A fixture no longer offered by its host is a coverage problem, not proof of
// a Compass-wide outage. A valid empty availability window is healthy.
function classifyProbe(
  profile: Sample | null,
  slots: Sample | null,
): ProbeOutcome {
  if (profile && [404, 410].includes(profile.status)) {
    return "fixture-missing-or-disabled";
  }
  if (!profile || !successful(profile.status)) {
    return "profile-request-error";
  }
  const page = object(profile.json);
  if (typeof page?.["enabled"] !== "boolean") return "profile-invalid";
  if (!page["enabled"]) return "fixture-missing-or-disabled";

  if (!slots || !successful(slots.status)) return "slots-request-error";
  const availability = object(slots.json);
  if (
    typeof availability?.["bookable"] !== "boolean" ||
    !Array.isArray(availability["slots"]) ||
    !availability["slots"].every(validSlot)
  ) {
    return "slots-invalid";
  }
  if (!availability["bookable"]) return "fixture-paused";
  return availability["slots"].length === 0 ? "empty" : "available";
}

const ok = (json: unknown): Sample => ({ status: 200, json });
const enabled = ok({ enabled: true });
const empty = ok({ bookable: true, slots: [] });

test.describe("booking probe classification", () => {
  test("accepts a valid empty window and valid slot data", () => {
    expect(classifyProbe(enabled, empty)).toBe("empty");
    expect(
      classifyProbe(
        enabled,
        ok({
          bookable: true,
          slots: [
            {
              slotStart: "2030-01-02T16:00:00Z",
              slotEnd: "2030-01-02T16:30:00Z",
            },
          ],
        }),
      ),
    ).toBe("available");
  });

  test("distinguishes missing, disabled, and paused fixtures from outages", () => {
    expect(classifyProbe({ status: 404, json: null }, null)).toBe(
      "fixture-missing-or-disabled",
    );
    expect(classifyProbe(ok({ enabled: false }), null)).toBe(
      "fixture-missing-or-disabled",
    );
    expect(classifyProbe(enabled, ok({ bookable: false, slots: [] }))).toBe(
      "fixture-paused",
    );
  });

  test("does not mistake request errors or bad contracts for empty availability", () => {
    expect(classifyProbe({ status: 503, json: null }, null)).toBe(
      "profile-request-error",
    );
    expect(classifyProbe(enabled, { status: 502, json: null })).toBe(
      "slots-request-error",
    );
    expect(classifyProbe(enabled, null)).toBe("slots-request-error");
    expect(classifyProbe(ok({}), empty)).toBe("profile-invalid");
    expect(classifyProbe(enabled, ok({ slots: [] }))).toBe("slots-invalid");
    expect(
      classifyProbe(
        enabled,
        ok({ bookable: true, slots: [{ slotStart: "bad", slotEnd: "bad" }] }),
      ),
    ).toBe("slots-invalid");
  });
});

async function sampleResponse(responses: Response[]): Promise<Sample | null> {
  // A browser-level retry may recover the same request. Prefer a success,
  // while noting any transient failure separately from the final outcome.
  const response = responses.find((entry) => entry.ok()) ?? responses[0];
  if (!response) return null;
  return {
    status: response.status(),
    json: await response.json().catch(() => null),
  };
}

const PRODUCTION_HOSTS = ["compasscalendar.com", "www.compasscalendar.com"];

test("guest booking probe renders real availability and blocks mutation requests", async ({
  page,
  baseURL,
}, testInfo) => {
  // The ordinary PR E2E suite exercises the classifier, never a live host.
  // Keep a misconfigured remote run failing instead of silently skipping it.
  test.skip(
    testInfo.project.name === "chromium-desktop",
    "Live guest probe runs only in the dedicated remote config",
  );
  const target = new URL(baseURL ?? "");
  const staging = target.hostname === "staging.compasscalendar.com";
  const allowedHosts = staging ? [target.hostname] : PRODUCTION_HOSTS;
  if (
    target.protocol !== "https:" ||
    !allowedHosts.includes(target.hostname) ||
    target.username ||
    target.password
  ) {
    throw new Error("Booking probe target is not an approved deployment");
  }

  // Same public fixture default already used by the production uptime monitor.
  // Staging runs must name their own fixture explicitly.
  const slug = process.env.UPTIME_PUBLIC_MEET_SLUG || (staging ? "" : "tyler");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error("Booking probe fixture is missing or invalid");
  }

  await page.setViewportSize({ width: 393, height: 851 });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.protocol !== "https:" ||
      !allowedHosts.includes(url.hostname) ||
      !["GET", "HEAD"].includes(request.method())
    ) {
      await route.abort();
      return;
    }
    await route.continue();
  });

  const profiles: Response[] = [];
  const availability: Response[] = [];
  const profilePath = `/api/booking/pages/${slug}`;
  page.on("response", (response) => {
    if (response.request().method() !== "GET") return;
    const path = new URL(response.url()).pathname;
    if (path === profilePath) profiles.push(response);
    if (path === `${profilePath}/slots`) availability.push(response);
  });

  // Do not choose or submit a meeting. The live slot response and the final
  // picker prove that the public guest page can load and render availability.
  // No fixed date or particular number of free slots is required.
  const response = await page
    .goto(`/meet/${slug}?tz=UTC`, { waitUntil: "domcontentloaded" })
    .catch(() => null);
  if (!response?.ok()) {
    throw new Error("BOOKING_PROBE: public page navigation failed");
  }

  const picker = page.getByRole("heading", {
    name: "Pick a time",
    exact: true,
  });
  const endState = picker
    .or(
      page.getByRole("heading", {
        name: /^(Meeting page not found|Open times are paused|Could not load meeting|This link was already used)$/,
      }),
    )
    .or(page.getByText("Could not load times.", { exact: true }));
  const reachedTerminal = await endState
    .first()
    .waitFor({ state: "visible", timeout: 60_000 })
    .then(
      () => true,
      () => false,
    );

  const profile = await sampleResponse(profiles);
  const slots = await sampleResponse(availability);
  const outcome = classifyProbe(profile, slots);
  const statusSummary = `profile=${profile?.status ?? "none"} slots=${slots?.status ?? "none"}`;
  if (
    outcome === "fixture-missing-or-disabled" ||
    outcome === "fixture-paused"
  ) {
    throw new Error(
      `BOOKING_PROBE_COVERAGE_GAP: ${outcome}; ${statusSummary}. Verify the fixture, not outage proof.`,
    );
  }
  if (outcome !== "available" && outcome !== "empty") {
    throw new Error(`BOOKING_PROBE_FAILED: ${outcome}; ${statusSummary}`);
  }
  if (!reachedTerminal || !(await picker.isVisible())) {
    throw new Error(
      `BOOKING_PROBE_FAILED: valid responses but no guest picker; ${statusSummary}`,
    );
  }

  if ([...profiles, ...availability].some((entry) => !entry.ok())) {
    console.warn("BOOKING_PROBE: an HTTP request failed before recovery");
  }
  // Deliberately omit names, link, slot counts, timestamps, and payloads.
  console.log(`BOOKING_PROBE_OK: guest picker ready; ${outcome} availability`);
});
