import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  type BookingPageStatusReason,
  type BookingPageStatusResponse,
} from "@core/types/booking.contracts";
import { CalendarIdSchema } from "@core/types/domain-primitives";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import {
  createMockCalendar,
  createMockConnection,
} from "@web/__tests__/utils/factories/calendar.factory";
import { RECONNECT_CALENDAR_LABEL } from "@web/auth/providers/provider-copy.util";
import { userMetadataActions } from "@web/auth/state/user-metadata.store";
import {
  BOOKING_LIVE_STATUS_COPY,
  BookingStatusHeader,
} from "@web/booking/BookingStatusHeader";
import {
  BOOKING_BILLING_STATUS_COPY,
  BOOKING_DELAYED_STATUS_COPY,
  BOOKING_IMPORTING_STATUS_COPY,
  BOOKING_NOT_BOOKABLE_PREFIX,
} from "@web/booking/booking-bookability.copy";
import { createObjectIdString } from "@web/common/utils/id/object-id.util";
import { describe, expect, it } from "bun:test";

const calendarId = CalendarIdSchema.parse(createObjectIdString());
const workCalendar = createMockCalendar({ id: calendarId, name: "Work" });
const bookingUrl = "https://compasscalendar.com/meet/hostuser";
const connection = createMockConnection("host@example.com", {
  connectionState: "RECONNECT_REQUIRED",
  state: "actionRequired",
});
const healthyConnection = createMockConnection("host@example.com");

const renderHeader = (
  status: BookingPageStatusResponse | undefined,
  reasonOverrides: {
    connections?: (typeof connection)[];
    statusFailed?: boolean;
    onRetryStatus?: () => void;
  } = {},
) => {
  userMetadataActions.set({
    connections: reasonOverrides.connections ?? [connection],
  });
  const { wrapper } = createStoreWrapper();
  return render(
    <BookingStatusHeader
      addressPreview={null}
      aggregateState="HEALTHY"
      savedUrl={null}
      calendars={[workCalendar]}
      connections={reasonOverrides.connections ?? [connection]}
      hasHealthyConnection
      isLive
      isPending={false}
      onToggle={() => undefined}
      status={status}
      statusFailed={reasonOverrides.statusFailed}
      onRetryStatus={reasonOverrides.onRetryStatus}
    />,
    { wrapper },
  );
};

const unbookable = (
  reasons: BookingPageStatusReason[],
): BookingPageStatusResponse => ({
  bookable: false,
  reasons,
});

describe("BookingStatusHeader", () => {
  it("reports a failed status check instead of showing stale readiness", () => {
    let retried = false;
    renderHeader(
      { bookable: true, reasons: [] },
      {
        connections: [healthyConnection],
        statusFailed: true,
        onRetryStatus: () => {
          retried = true;
        },
      },
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not check if guests can book.",
    );
    expect(
      screen.queryByText(BOOKING_LIVE_STATUS_COPY),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry status check" }));
    expect(retried).toBe(true);
  });

  it("says the page is on when guests can book", () => {
    renderHeader(
      { bookable: true, reasons: [] },
      { connections: [healthyConnection] },
    );

    expect(screen.getByText(BOOKING_LIVE_STATUS_COPY)).toBeInTheDocument();
  });

  it("shows no status line while the live status is still loading", () => {
    renderHeader(undefined, { connections: [healthyConnection] });

    expect(
      screen.queryByText(BOOKING_LIVE_STATUS_COPY),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(new RegExp(BOOKING_NOT_BOOKABLE_PREFIX)),
    ).not.toBeInTheDocument();
  });

  it("swaps the live line for the blocker notice in the same slot", () => {
    const { container } = renderHeader(
      unbookable([
        {
          kind: "connection",
          reason: "importing",
          connectionState: "importing",
        },
      ]),
      { connections: [] },
    );

    expect(
      screen.queryByText(BOOKING_LIVE_STATUS_COPY),
    ).not.toBeInTheDocument();
    expect(container).toHaveTextContent(BOOKING_IMPORTING_STATUS_COPY);
  });

  it("renders no bookability line when status is bookable", () => {
    renderHeader(
      { bookable: true, reasons: [] },
      {
        connections: [healthyConnection],
      },
    );

    expect(
      screen.queryByText(new RegExp(BOOKING_NOT_BOOKABLE_PREFIX)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("renders reconnect only for actionRequired connections", () => {
    renderHeader(
      unbookable([
        {
          kind: "connection",
          reason: "actionRequired",
          connectionState: "actionRequired",
        },
      ]),
    );

    expect(
      screen.getByText(
        /Guests can't book right now: Google Calendar needs reconnecting/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).toBeInTheDocument();
  });

  it("renders reconnect for a disconnected connection", () => {
    const disconnected = createMockConnection("host@example.com", {
      connectionState: "RECONNECT_REQUIRED",
      state: "disconnected",
    });
    renderHeader(
      unbookable([
        {
          kind: "connection",
          reason: "disconnected",
          connectionState: "disconnected",
        },
      ]),
      { connections: [disconnected] },
    );

    expect(
      screen.getByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).toBeInTheDocument();
  });

  it("renders importing copy without a reconnect button", () => {
    renderHeader(
      unbookable([
        {
          kind: "connection",
          reason: "importing",
          connectionState: "importing",
        },
      ]),
      { connections: [] },
    );

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: ${BOOKING_IMPORTING_STATUS_COPY}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("renders delayed copy without a reconnect button", () => {
    renderHeader(
      unbookable([
        {
          kind: "connection",
          reason: "delayed",
          connectionState: "delayed",
        },
      ]),
      { connections: [] },
    );

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: ${BOOKING_DELAYED_STATUS_COPY}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("names a stale blocking calendar", () => {
    renderHeader(
      unbookable([{ kind: "calendar", reason: "stale", calendarId }]),
      { connections: [] },
    );

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: Work hasn't synced recently. Guests can book once it catches up.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("falls back when a notImported calendar is unnamed", () => {
    renderHeader(unbookable([{ kind: "calendar", reason: "notImported" }]), {
      connections: [],
    });

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: A blocking calendar is no longer synced. Remove it from Blocking calendars or reconnect the account.`,
      ),
    ).toBeInTheDocument();
  });

  it("names a read-only destination", () => {
    renderHeader(
      unbookable([{ kind: "calendar", reason: "notWritable", calendarId }]),
      { connections: [healthyConnection] },
    );

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: Work can't accept new events. Choose a writable destination or reconnect the account.`,
      ),
    ).toBeInTheDocument();
  });

  it("falls back when a read-only destination is unnamed", () => {
    renderHeader(unbookable([{ kind: "calendar", reason: "notWritable" }]), {
      connections: [],
    });

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: The destination calendar can't accept new events. Choose a writable destination or reconnect the account.`,
      ),
    ).toBeInTheDocument();
  });

  it("explains that an all-paid page paused after access expired", () => {
    renderHeader(
      unbookable([{ kind: "billing", reason: "PAID_MEETINGS_PAUSED" }]),
      { connections: [] },
    );
    expect(
      screen.getByText(
        /Guests can't book right now: New paid bookings are paused/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Subscribe or offer a free meeting type/),
    ).toBeInTheDocument();
  });

  it("renders billing copy", () => {
    renderHeader(
      unbookable([{ kind: "billing", reason: "BILLING_REQUIRED" }]),
      { connections: [] },
    );

    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: ${BOOKING_BILLING_STATUS_COPY}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).not.toBeInTheDocument();
  });

  it("shows one message and one action when several reasons stack up", () => {
    renderHeader(
      unbookable([
        { kind: "calendar", reason: "stale", calendarId },
        {
          kind: "connection",
          reason: "actionRequired",
          connectionState: "actionRequired",
        },
        { kind: "calendar", reason: "stale" },
      ]),
    );

    expect(
      screen.getAllByText(new RegExp(BOOKING_NOT_BOOKABLE_PREFIX)),
    ).toHaveLength(1);
    expect(
      screen.getByText(
        `${BOOKING_NOT_BOOKABLE_PREFIX}: Google Calendar needs reconnecting.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: RECONNECT_CALENDAR_LABEL.google }),
    ).toHaveLength(1);
  });

  it("shows off copy when a saved link exists but the page is off", () => {
    const { wrapper } = createStoreWrapper();
    render(
      <BookingStatusHeader
        addressPreview={`${window.location.origin}/meet/hostuser`}
        aggregateState="HEALTHY"
        savedUrl={bookingUrl}
        calendars={[workCalendar]}
        connections={[]}
        hasHealthyConnection
        isLive={false}
        isPending={false}
        onToggle={() => undefined}
        status={undefined}
      />,
      { wrapper },
    );

    expect(
      screen.getByText("Off. Guests can use this link once you turn it on."),
    ).toBeInTheDocument();
  });

  it("shows It will be at for a first-run page with no saved link", () => {
    const { wrapper } = createStoreWrapper();
    render(
      <BookingStatusHeader
        addressPreview={`${window.location.origin}/meet/hostuser`}
        aggregateState="HEALTHY"
        savedUrl={null}
        calendars={[workCalendar]}
        connections={[]}
        hasHealthyConnection
        isLive={false}
        isPending={false}
        onToggle={() => undefined}
        status={undefined}
      />,
      { wrapper },
    );

    expect(screen.queryByLabelText("Meeting link")).not.toBeInTheDocument();
    expect(
      screen.getByText("Off. Turn it on to share your link."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`It will be at ${window.location.origin}/meet/hostuser`),
    ).toBeInTheDocument();
  });
});
