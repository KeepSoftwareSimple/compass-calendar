import { BookingSlugSchema } from "@core/types/booking.contracts";
import { CalendarIdSchema } from "@core/types/domain-primitives";
import { reconnectAlertApplies } from "@backend/email/booking-reconnect-email";
import { describe, expect, it } from "bun:test";

const destinationCalendarId = CalendarIdSchema.parse(
  "000000000000000000000001",
);
const blocker = CalendarIdSchema.parse("000000000000000000000002");
const page = {
  enabled: true,
  bookingSlug: BookingSlugSchema.parse("example"),
  destinationCalendarId,
  blockingCalendarIds: [blocker],
};

describe("revoked calendar reconnect alert relevance", () => {
  it("notifies for a destination or selected blocker", () => {
    expect(reconnectAlertApplies(page, [destinationCalendarId])).toBe(true);
    expect(reconnectAlertApplies(page, [blocker])).toBe(true);
  });
  it("ignores nonblocking, unpublished, disabled or missing pages", () => {
    expect(reconnectAlertApplies(page, ["unrelated"])).toBe(false);
    expect(reconnectAlertApplies({ ...page, enabled: false }, [blocker])).toBe(
      false,
    );
    expect(
      reconnectAlertApplies({ ...page, bookingSlug: undefined }, [blocker]),
    ).toBe(false);
    expect(reconnectAlertApplies(null, [blocker])).toBe(false);
  });
});
