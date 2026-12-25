import {
  formatAvailabilityMessage,
  mergeOfferedWindows,
  OfferedWindowsSchema,
} from "@core/booking/availability-message";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import { describe, expect, it } from "bun:test";

const chicago = "America/Chicago";

describe("mergeOfferedWindows", () => {
  it("sorts and merges overlapping and touching windows", () => {
    expect(
      mergeOfferedWindows([
        { start: "2027-01-05T20:00:00.000Z", end: "2027-01-05T21:00:00.000Z" },
        { start: "2027-01-05T16:00:00.000Z", end: "2027-01-05T17:00:00.000Z" },
        { start: "2027-01-05T17:00:00.000Z", end: "2027-01-05T17:30:00.000Z" },
      ]),
    ).toEqual([
      { start: "2027-01-05T16:00:00.000Z", end: "2027-01-05T17:30:00.000Z" },
      { start: "2027-01-05T20:00:00.000Z", end: "2027-01-05T21:00:00.000Z" },
    ]);
  });
});

describe("OfferedWindowsSchema", () => {
  it("rejects a window that ends before it starts", () => {
    expect(
      OfferedWindowsSchema.safeParse([
        { start: "2027-01-05T17:00:00.000Z", end: "2027-01-05T16:00:00.000Z" },
      ]).success,
    ).toBe(false);
  });
});

describe("formatAvailabilityMessage", () => {
  it("lists one line per day in the host's zone", () => {
    const message = formatAvailabilityMessage({
      timeZone: chicago,
      windows: [
        // Tue Jan 5, 2:00 to 4:00 PM CST
        { start: "2027-01-05T20:00:00.000Z", end: "2027-01-05T22:00:00.000Z" },
        // Mon Jan 4, 10:00 to 11:30 AM CST
        { start: "2027-01-04T16:00:00.000Z", end: "2027-01-04T17:30:00.000Z" },
        // Mon Jan 4, 1:00 to 2:00 PM CST
        { start: "2027-01-04T19:00:00.000Z", end: "2027-01-04T20:00:00.000Z" },
      ],
    });

    expect(message).toBe(
      [
        "Here are a few times that work for me (CST):",
        "",
        "Mon, Jan 4: 10:00 to 11:30 AM, 1:00 to 2:00 PM",
        "Tue, Jan 5: 2:00 to 4:00 PM",
      ].join("\n"),
    );
  });

  it("writes a range across noon with both halves of the day", () => {
    const message = formatAvailabilityMessage({
      timeZone: chicago,
      windows: [
        { start: "2027-01-04T15:00:00.000Z", end: "2027-01-04T18:00:00.000Z" },
      ],
    });
    expect(message).toContain("Mon, Jan 4: 9:00 AM to 12:00 PM");
  });

  it("adds the second zone and the booking link", () => {
    const message = formatAvailabilityMessage({
      timeZone: chicago,
      secondTimeZone: "Europe/Berlin",
      bookingUrl: "https://compasscalendar.com/meet/ada?once=abc",
      windows: [
        { start: "2027-01-04T16:00:00.000Z", end: "2027-01-04T17:30:00.000Z" },
      ],
    });

    expect(message).toBe(
      [
        "Here are a few times that work for me (CST):",
        "",
        "Mon, Jan 4: 10:00 to 11:30 AM CST (5:00 to 6:30 PM GMT+1)",
        "",
        "If it's easier, you can book one of these times here: https://compasscalendar.com/meet/ada?once=abc",
      ].join("\n"),
    );
  });

  it("splits a window that runs past midnight into two days", () => {
    const message = formatAvailabilityMessage({
      timeZone: chicago,
      windows: [
        // Mon Jan 4, 11:00 PM to Tue Jan 5, 1:00 AM CST
        { start: "2027-01-05T05:00:00.000Z", end: "2027-01-05T07:00:00.000Z" },
      ],
    });
    expect(message).toContain("Mon, Jan 4: 11:00 PM to 12:00 AM");
    expect(message).toContain("Tue, Jan 5: 12:00 to 1:00 AM");
  });

  it("returns nothing for no windows", () => {
    expect(formatAvailabilityMessage({ timeZone: chicago, windows: [] })).toBe(
      "",
    );
  });

  it("labels the host zone with the shared abbreviation", () => {
    const at = new Date("2027-01-04T16:00:00.000Z");
    const kolkata = "Asia/Kolkata";
    const message = formatAvailabilityMessage({
      timeZone: kolkata,
      windows: [
        { start: "2027-01-04T16:00:00.000Z", end: "2027-01-04T17:30:00.000Z" },
      ],
    });
    expect(message).toContain(`(${formatTimeZoneAbbreviation(kolkata, at)}):`);
  });
});
