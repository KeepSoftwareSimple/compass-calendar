import {
  pageHandler,
  reservationGetHandler,
} from "@booking-web/__tests__/public-booking.msw";
import { formatBookingSlotTime } from "@booking-web/booking/public-booking.format";
import { releasePublicBookingPageHeadingFocus } from "@booking-web/booking/use-booking-heading-focus";
import { routeTree } from "@booking-web/routers/router.routes";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { Status } from "@core/errors/status.codes";
import { server } from "@web/__tests__/__mocks__/server/mock.server";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { ENV_WEB } from "@web/common/constants/env.constants";
import { afterEach, describe, expect, it } from "bun:test";

afterEach(() => {
  releasePublicBookingPageHeadingFocus();
});

const MEETING_TYPES = [
  { id: "default", label: "Quick chat", durationMinutes: 30 },
  { id: "type-deep", label: "Deep dive", durationMinutes: 60 },
  { id: "type-short", label: "Check-in", durationMinutes: 15 },
];

/** A future slot this UTC month; the page is pinned to `?tz=UTC`. */
function futureSlot() {
  const now = new Date();
  const start = new Date(now.getTime() + 60 * 60 * 1000);
  start.setUTCSeconds(0, 0);
  if (start.getUTCMonth() !== now.getUTCMonth()) {
    start.setTime(now.getTime() + 60 * 1000);
    start.setUTCSeconds(0, 0);
  }
  return {
    slotStart: start.toISOString(),
    slotEnd: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
  };
}

const slot = futureSlot();

function renderBookingRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultPendingMs: 0,
  });
  const { wrapper } = createStoreWrapper();
  const result = render(
    <HotkeysProvider>
      <RouterProvider router={router} />
    </HotkeysProvider>,
    { wrapper },
  );
  return { ...result, router };
}

function slotsHandler(seenTypeIds: Array<string | null>) {
  return http.get(
    `${ENV_WEB.API_BASEURL}/booking/pages/tylerdane/slots`,
    ({ request }) => {
      seenTypeIds.push(new URL(request.url).searchParams.get("meetingTypeId"));
      return HttpResponse.json(
        { bookable: true, slots: [slot] },
        { status: Status.OK },
      );
    },
  );
}

function multiTypePage() {
  return pageHandler({ meetingTypes: MEETING_TYPES });
}

describe("PublicBookingPage meeting types", () => {
  it("hides the picker and sends no type id on a one-type page", async () => {
    const seen: Array<string | null> = [];
    server.use(pageHandler(), slotsHandler(seen));
    renderBookingRoute("/meet/tylerdane?tz=UTC");

    expect(
      await screen.findByRole("heading", { name: "Pick a time" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Pick a meeting" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Price:/)).not.toBeInTheDocument();
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(seen.every((id) => id === null)).toBe(true);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(slot.slotStart, "UTC"),
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Your details" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Change time", exact: true }),
    ).toBeVisible();
    expect(
      screen.queryByText("30 min meeting", { exact: true }),
    ).not.toBeInTheDocument();
  });

  it("shows mixed prices and the selected price before any time is picked", async () => {
    const user = userEvent.setup();
    server.use(
      pageHandler({
        meetingTypes: [
          MEETING_TYPES[0],
          {
            ...MEETING_TYPES[1],
            paymentPrice: { amountMinor: 7500, currency: "usd" },
          },
        ],
      }),
      slotsHandler([]),
    );
    renderBookingRoute("/meet/tylerdane?tz=UTC");

    expect(
      await screen.findByRole("button", { name: /Quick chat.*Free/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Price: Free")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Deep dive.*\$75\.00/ }),
    );
    expect(screen.getByText("Price: $75.00")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Pay .+ with Stripe/ }),
    ).not.toBeInTheDocument();
    const time = formatBookingSlotTime(slot.slotStart, "UTC");
    await user.click(await screen.findByRole("button", { name: time }));
    expect(screen.getByText("Deep dive", { exact: true })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Pay $75.00 with Stripe" }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Change meeting or time" }),
    );
    await user.click(screen.getByRole("button", { name: /Quick chat.*Free/ }));
    await user.click(await screen.findByRole("button", { name: time }));
    expect(screen.getByText("Quick chat", { exact: true })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Confirm meeting" }),
    ).toBeVisible();
    expect(
      screen.queryByText("Deep dive", { exact: true }),
    ).not.toBeInTheDocument();
  });

  it("does not advertise a hidden paid type or its price in the public picker", async () => {
    server.use(
      pageHandler({
        meetingTypes: [
          MEETING_TYPES[0],
          MEETING_TYPES[2],
          {
            ...MEETING_TYPES[1],
            hidden: true,
            paymentPrice: { amountMinor: 7500, currency: "usd" },
          },
        ],
      }),
      slotsHandler([]),
    );
    renderBookingRoute("/meet/tylerdane?tz=UTC");
    expect(
      await screen.findByRole("heading", { name: "Pick a meeting" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Deep dive/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Price:|\$75\.00/)).not.toBeInTheDocument();
  });

  it("opens the type from ?type= and asks for its slots", async () => {
    const seen: Array<string | null> = [];
    server.use(multiTypePage(), slotsHandler(seen));
    renderBookingRoute("/meet/tylerdane?tz=UTC&type=type-deep");

    expect(
      await screen.findByRole("button", { name: /Deep dive/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 hour")).toBeInTheDocument();
    await waitFor(() => expect(seen).toContain("type-deep"));
  });

  it.each(["gone", "%21"])(
    "rejects an unavailable explicit type %s",
    async (id) => {
      const seen: Array<string | null> = [];
      server.use(multiTypePage(), slotsHandler(seen));
      renderBookingRoute(`/meet/tylerdane?tz=UTC&type=${id}`);

      expect(
        await screen.findByRole("heading", {
          name: "Meeting type unavailable",
        }),
      ).toBeVisible();
      expect(
        screen.getByRole("link", { name: "See other meeting types" }),
      ).toHaveAttribute("href", "/meet/tylerdane?tz=UTC");
      expect(
        screen.queryByRole("button", { name: /Quick chat/ }),
      ).not.toBeInTheDocument();
      expect(seen).not.toContain(null);
    },
  );

  it("switches type with 1, 2 and 3 and keeps type #1 links short", async () => {
    const user = userEvent.setup({ delay: null });
    const seen: Array<string | null> = [];
    server.use(multiTypePage(), slotsHandler(seen));
    const { router } = renderBookingRoute("/meet/tylerdane?tz=UTC");

    expect(
      await screen.findByRole("button", { name: /Quick chat/ }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.keyboard("3");
    expect(screen.getByRole("button", { name: /Check-in/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(router.state.location.search).toMatchObject({ type: "type-short" });
    expect(screen.getByText("15 minutes")).toBeInTheDocument();
    await waitFor(() => expect(seen).toContain("type-short"));

    await user.keyboard("1");
    expect(screen.getByRole("button", { name: /Quick chat/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(router.state.location.search).not.toHaveProperty("type");
  });

  it("books the picked type with its id and length", async () => {
    const user = userEvent.setup({ delay: null });
    let postedBody: unknown;
    server.use(
      multiTypePage(),
      slotsHandler([]),
      reservationGetHandler(slot.slotStart),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/pages/tylerdane/reservations`,
        async ({ request }) => {
          postedBody = await request.json();
          return HttpResponse.json(
            {
              reservationId: "000000000000000000000099",
              slotStart: slot.slotStart,
              slotEnd: slot.slotEnd,
              guestTimeZone: "UTC",
              cancelUrl:
                "https://compasscalendar.com/meet/cancel/000000000000000000000099?token=abc",
              rescheduleUrl:
                "https://compasscalendar.com/meet/reschedule/000000000000000000000099?token=abc",
            },
            { status: Status.OK },
          );
        },
      ),
    );
    renderBookingRoute("/meet/tylerdane?tz=UTC");

    await user.click(await screen.findByRole("button", { name: /Deep dive/ }));
    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(slot.slotStart, "UTC"),
      }),
    );
    expect(
      screen.queryByRole("heading", { name: "Pick a meeting" }),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Guest User");
    await user.type(screen.getByLabelText("Email"), "guest@example.com");
    await user.click(screen.getByRole("button", { name: "Confirm meeting" }));

    await waitFor(() =>
      expect(postedBody).toMatchObject({
        slotStart: slot.slotStart,
        durationMinutes: 60,
        meetingTypeId: "type-deep",
      }),
    );
  });
  it("books type #1 with its id on a one-type page", async () => {
    const user = userEvent.setup({ delay: null });
    let postedBody: unknown;
    server.use(
      pageHandler(),
      slotsHandler([]),
      reservationGetHandler(slot.slotStart),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/pages/tylerdane/reservations`,
        async ({ request }) => {
          postedBody = await request.json();
          return HttpResponse.json(
            {
              reservationId: "000000000000000000000099",
              slotStart: slot.slotStart,
              slotEnd: slot.slotEnd,
              guestTimeZone: "UTC",
              cancelUrl:
                "https://compasscalendar.com/meet/cancel/000000000000000000000099?token=abc",
              rescheduleUrl:
                "https://compasscalendar.com/meet/reschedule/000000000000000000000099?token=abc",
            },
            { status: Status.OK },
          );
        },
      ),
    );
    renderBookingRoute("/meet/tylerdane?tz=UTC");

    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(slot.slotStart, "UTC"),
      }),
    );
    expect(
      screen.queryByRole("heading", { name: "Pick a meeting" }),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Guest User");
    await user.type(screen.getByLabelText("Email"), "guest@example.com");
    await user.click(screen.getByRole("button", { name: "Confirm meeting" }));

    await waitFor(() =>
      expect(postedBody).toMatchObject({
        slotStart: slot.slotStart,
        durationMinutes: 30,
        meetingTypeId: "default",
      }),
    );
  });
  it("asks the type's questions and sends the answers", async () => {
    const user = userEvent.setup({ delay: null });
    let postedBody: unknown;
    server.use(
      pageHandler({
        meetingTypes: [
          {
            id: "default",
            label: "Quick chat",
            durationMinutes: 30,
            questions: [
              {
                id: "company",
                label: "Company",
                kind: "short",
                required: true,
              },
              {
                id: "plan",
                label: "Plan",
                kind: "choice",
                required: false,
                options: ["Starter", "Pro"],
              },
            ],
          },
        ],
      }),
      slotsHandler([]),
      reservationGetHandler(slot.slotStart),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/pages/tylerdane/reservations`,
        async ({ request }) => {
          postedBody = await request.json();
          return HttpResponse.json(
            {
              reservationId: "000000000000000000000099",
              slotStart: slot.slotStart,
              slotEnd: slot.slotEnd,
              guestTimeZone: "UTC",
              cancelUrl:
                "https://compasscalendar.com/meet/cancel/000000000000000000000099?token=abc",
              rescheduleUrl:
                "https://compasscalendar.com/meet/reschedule/000000000000000000000099?token=abc",
            },
            { status: Status.OK },
          );
        },
      ),
    );
    renderBookingRoute("/meet/tylerdane?tz=UTC");

    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(slot.slotStart, "UTC"),
      }),
    );
    await user.type(screen.getByLabelText("Name"), "Guest User");
    await user.type(screen.getByLabelText("Email"), "guest@example.com");
    await user.click(screen.getByRole("button", { name: "Confirm meeting" }));

    expect(await screen.findByText("Answer this question.")).toBeVisible();
    expect(screen.getByLabelText("Company")).toHaveFocus();
    expect(postedBody).toBeUndefined();

    await user.type(screen.getByLabelText("Company"), "Acme");
    await user.selectOptions(screen.getByLabelText("Plan (optional)"), "Pro");
    await user.click(screen.getByRole("button", { name: "Confirm meeting" }));

    await waitFor(() =>
      expect(postedBody).toMatchObject({
        meetingTypeId: "default",
        answers: [
          { questionId: "company", value: "Acme" },
          { questionId: "plan", value: "Pro" },
        ],
      }),
    );
  });
});
