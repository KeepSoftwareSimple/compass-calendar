import {
  BOOKING_ATTRIBUTION_CAMPAIGN,
  isBookingAttributionUrl,
} from "@core/booking/booking-attribution";
import { describe, expect, it } from "bun:test";

describe("isBookingAttributionUrl", () => {
  it("recognizes both surfaces Compass tags with the campaign", () => {
    expect(
      isBookingAttributionUrl(
        `https://www.compasscalendar.com/meet?utm_source=compass_meet&utm_medium=invite&utm_campaign=${BOOKING_ATTRIBUTION_CAMPAIGN}`,
      ),
    ).toBe(true);
    expect(
      isBookingAttributionUrl(
        `/meet?utm_source=compass_meet&utm_medium=booking_page&utm_campaign=${BOOKING_ATTRIBUTION_CAMPAIGN}&utm_content=confirmation`,
      ),
    ).toBe(true);
  });

  it("leaves a host's or guest's own links alone", () => {
    expect(
      isBookingAttributionUrl("https://www.compasscalendar.com/meet/alice"),
    ).toBe(false);
    expect(
      isBookingAttributionUrl(
        "https://www.compasscalendar.com/meet?utm_campaign=newsletter",
      ),
    ).toBe(false);
    expect(isBookingAttributionUrl("https://zoom.us/j/1")).toBe(false);
  });
});
