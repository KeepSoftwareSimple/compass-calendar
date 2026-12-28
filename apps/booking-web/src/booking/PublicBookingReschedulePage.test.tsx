import {
  pageHandler,
  reservationGetHandler as publicReservationGetHandler,
} from "@booking-web/__tests__/public-booking.msw";
import {
  formatBookingDateKey,
  formatBookingMonthDayLabel,
  formatBookingSlotLabel,
  formatBookingSlotTime,
} from "@booking-web/booking/public-booking.format";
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
import { describe, expect, it } from "bun:test";

const reservationId = "000000000000000000000099";
const reschedulePath = `/meet/reschedule/${reservationId}?token=abc`;
const slotStart = (() => {
  const start = new Date(Date.now() + 48 * 60 * 60 * 1000);
  start.setUTCMinutes(0, 0, 0);
  start.setUTCHours(15, 0, 0, 0);
  return start.toISOString();
})();
const slotEnd = new Date(Date.parse(slotStart) + 30 * 60 * 1000).toISOString();
const alternateSlotStart = new Date(
  Date.parse(slotStart) + 60 * 60 * 1000,
).toISOString();
const alternateSlotEnd = new Date(
  Date.parse(alternateSlotStart) + 30 * 60 * 1000,
).toISOString();
const offeredSlots = [
  { slotStart: alternateSlotStart, slotEnd: alternateSlotEnd },
];

function reservationGetHandler(overrides: Record<string, unknown> = {}) {
  return publicReservationGetHandler(slotStart, overrides, reservationId);
}

function reservationSlotsHandler(
  onRequest?: (url: URL) => void,
  slots = offeredSlots,
) {
  return http.get(
    `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/slots`,
    ({ request }) => {
      onRequest?.(new URL(request.url));
      return HttpResponse.json(
        { bookable: true, slots },
        { status: Status.OK },
      );
    },
  );
}

function renderRescheduleRoute(path: string) {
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

describe("PublicBookingReschedulePage", () => {
  it("does not POST on load and sends one POST on Confirm", async () => {
    const user = userEvent.setup({ delay: null });
    const posts: unknown[] = [];

    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/reschedule`,
        async ({ request }) => {
          posts.push(await request.json());
          return HttpResponse.json(
            {
              reservationId,
              slotStart,
              slotEnd,
              guestTimeZone: "UTC",
              durationMinutes: 30,
              hostDisplayName: "Tyler Dane",
              status: "confirmed",
              bookingSlug: "tylerdane",
            },
            { status: Status.OK },
          );
        },
      ),
    );

    const { router } = renderRescheduleRoute(reschedulePath);

    expect(
      await screen.findByRole("heading", {
        name: "Reschedule your meeting with Tyler Dane",
      }),
    ).toHaveFocus();
    expect(posts).toHaveLength(0);

    expect(screen.queryByText(/^New time:/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: formatBookingSlotTime(slotStart, "UTC"),
      }),
    ).not.toBeInTheDocument();

    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    // The bar names the picked slot: on a phone the highlighted slot
    // scrolls away under it.
    expect(
      screen.getByText(
        `New time: ${formatBookingSlotLabel(alternateSlotStart, "UTC")}`,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(posts).toEqual([
        {
          token: "abc",
          slotStart: alternateSlotStart,
          guestTimeZone: "UTC",
          durationMinutes: 30,
        },
      ]);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/meet/confirmed/${reservationId}`,
      );
    });
    expect(router.state.location.state).toMatchObject({
      cancelUrl: `${window.location.origin}/meet/cancel/${reservationId}?token=abc`,
      rescheduleUrl: `${window.location.origin}/meet/reschedule/${reservationId}?token=abc`,
    });
  });

  it("sends the optional reschedule reason with the new time", async () => {
    const user = userEvent.setup({ delay: null });
    const posts: unknown[] = [];

    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/reschedule`,
        async ({ request }) => {
          posts.push(await request.json());
          return HttpResponse.json(
            {
              reservationId,
              slotStart: alternateSlotStart,
              slotEnd: alternateSlotEnd,
              guestTimeZone: "UTC",
              durationMinutes: 30,
              hostDisplayName: "Tyler Dane",
              status: "confirmed",
              bookingSlug: "tylerdane",
            },
            { status: Status.OK },
          );
        },
      ),
    );

    renderRescheduleRoute(reschedulePath);

    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    await user.type(
      screen.getByRole("textbox", {
        name: "Reason for rescheduling (optional)",
      }),
      "  Flight moved  ",
    );
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(posts).toEqual([
        {
          token: "abc",
          slotStart: alternateSlotStart,
          guestTimeZone: "UTC",
          durationMinutes: 30,
          reason: "Flight moved",
        },
      ]);
    });
  });

  it("does not POST twice if Confirm is clicked while in flight", async () => {
    const user = userEvent.setup({ delay: null });
    let posts = 0;
    let releasePost: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releasePost = resolve;
    });

    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/reschedule`,
        async () => {
          posts += 1;
          await gate;
          return HttpResponse.json(
            {
              reservationId,
              slotStart,
              slotEnd,
              guestTimeZone: "UTC",
              durationMinutes: 30,
              hostDisplayName: "Tyler Dane",
              status: "confirmed",
              bookingSlug: "tylerdane",
            },
            { status: Status.OK },
          );
        },
      ),
    );

    renderRescheduleRoute(reschedulePath);
    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await user.click(screen.getByRole("button", { name: "Confirming..." }));
    releasePost?.();

    await waitFor(() => {
      expect(posts).toBe(1);
    });
  });

  it("shows not-found without fetching slots when the token is missing", async () => {
    let slotGets = 0;
    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(() => {
        slotGets += 1;
      }),
    );

    renderRescheduleRoute(`/meet/reschedule/${reservationId}`);

    expect(
      await screen.findByRole("heading", { name: "Meeting not found" }),
    ).toHaveFocus();
    expect(slotGets).toBe(0);
    expect(
      screen.queryByRole("heading", {
        name: "Reschedule your meeting with Tyler Dane",
      }),
    ).not.toBeInTheDocument();
  });

  it("stays on the picker and focuses the alert on 409", async () => {
    const user = userEvent.setup({ delay: null });

    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/reschedule`,
        () => HttpResponse.json({}, { status: Status.CONFLICT }),
      ),
    );

    const { router } = renderRescheduleRoute(reschedulePath);
    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This time is no longer available. Pick another slot.",
    );
    expect(
      screen.getByRole("heading", {
        name: "Reschedule your meeting with Tyler Dane",
      }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      `/meet/reschedule/${reservationId}`,
    );
  });

  it("shows a calm canceled heading instead of the picker", async () => {
    let slotGets = 0;
    server.use(
      reservationGetHandler({ status: "cancelled" }),
      pageHandler(),
      reservationSlotsHandler(() => {
        slotGets += 1;
      }),
    );

    renderRescheduleRoute(reschedulePath);

    expect(
      await screen.findByRole("heading", {
        name: "This meeting was canceled",
      }),
    ).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Confirm" }),
    ).not.toBeInTheDocument();
    expect(slotGets).toBe(0);
  });

  it("opens the picker on the meeting day when the URL has no date", async () => {
    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
    );

    renderRescheduleRoute(reschedulePath);

    const meetingDay = formatBookingDateKey(slotStart, "UTC");
    expect(
      await screen.findByRole("button", {
        name: formatBookingMonthDayLabel(meetingDay, "UTC"),
      }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the Current time card in the picker timezone after changing it", async () => {
    const user = userEvent.setup({ delay: null });
    server.use(
      reservationGetHandler({ guestTimeZone: "America/Chicago" }),
      pageHandler(),
      reservationSlotsHandler(),
    );

    renderRescheduleRoute(reschedulePath);
    await screen.findByRole("heading", {
      name: "Reschedule your meeting with Tyler Dane",
    });

    const initialLabel = formatBookingSlotLabel(slotStart, "UTC");
    expect(screen.getByText(initialLabel)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Timezone:/ }));
    await user.type(screen.getByRole("combobox"), "chicago");
    await user.keyboard("{Enter}");

    const chicagoLabel = formatBookingSlotLabel(slotStart, "America/Chicago");
    expect(screen.getByText(chicagoLabel)).toBeInTheDocument();
    expect(screen.queryByText(initialLabel)).not.toBeInTheDocument();
  });

  it("clears a selected slot on Escape and stays on the page", async () => {
    const user = userEvent.setup({ delay: null });
    server.use(
      reservationGetHandler(),
      pageHandler(),
      reservationSlotsHandler(),
    );

    const { router } = renderRescheduleRoute(reschedulePath);
    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    expect(screen.getByText(/^New time:/)).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByText(/^New time:/)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      `/meet/reschedule/${reservationId}`,
    );
    expect(router.state.location.search.slot).toBeUndefined();
  });
});

describe("PublicBookingReschedulePage meeting types", () => {
  it("keeps the meeting's own length when it differs from the page", async () => {
    const user = userEvent.setup({ delay: null });
    const posts: unknown[] = [];

    server.use(
      reservationGetHandler({
        durationMinutes: 60,
        meetingTypeLabel: "Deep dive",
      }),
      pageHandler({
        meetingTypes: [
          { id: "default", label: "Quick chat", durationMinutes: 30 },
          { id: "type-deep", label: "Deep dive", durationMinutes: 60 },
        ],
      }),
      reservationSlotsHandler(),
      http.post(
        `${ENV_WEB.API_BASEURL}/booking/reservations/${reservationId}/reschedule`,
        async ({ request }) => {
          posts.push(await request.json());
          return HttpResponse.json(
            {
              reservationId,
              slotStart,
              slotEnd,
              guestTimeZone: "UTC",
              durationMinutes: 60,
              hostDisplayName: "Tyler Dane",
              status: "confirmed",
              bookingSlug: "tylerdane",
            },
            { status: Status.OK },
          );
        },
      ),
    );

    renderRescheduleRoute(reschedulePath);

    await user.click(
      await screen.findByRole("button", {
        name: formatBookingSlotTime(alternateSlotStart, "UTC"),
      }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(posts).toEqual([
        expect.objectContaining({
          slotStart: alternateSlotStart,
          durationMinutes: 60,
        }),
      ]);
    });
  });
});
