import { type Event } from "@core/types/event.contracts";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import {
  guestNotifiedDeletedMessage,
  guestsNotifiedOnDelete,
} from "./delete-guest-notice";
import { describe, expect, it } from "bun:test";

const calendar = createMockCalendar({ accountEmail: "me@example.com" });

const withGuests = (organizerEmail: string): Event =>
  createMockEvent({
    calendarId: calendar.id,
    content: {
      kind: "details",
      title: "Sync",
      description: "",
      organizer: { email: organizerEmail, displayName: null },
      attendees: [
        {
          email: "Me@Example.com",
          displayName: "Me",
          responseStatus: "accepted",
        },
        {
          email: "ada@example.com",
          displayName: "Ada",
          responseStatus: "accepted",
        },
        {
          email: "bo@example.com",
          displayName: null,
          responseStatus: "needsAction",
        },
      ],
    },
  });

describe("guestsNotifiedOnDelete", () => {
  it("lists every guest but the user when the user organizes", () => {
    expect(
      guestsNotifiedOnDelete(withGuests("me@example.com"), calendar),
    ).toEqual(["Ada", "bo@example.com"]);
  });

  it("notifies no one on an event someone else organizes", () => {
    expect(
      guestsNotifiedOnDelete(withGuests("boss@example.com"), calendar),
    ).toEqual([]);
  });

  it("notifies no one on a calendar that can't invite", () => {
    const readOnly = createMockCalendar({
      accountEmail: "me@example.com",
      capabilities: { ...calendar.capabilities, canInviteAttendees: false },
    });
    expect(
      guestsNotifiedOnDelete(withGuests("me@example.com"), readOnly),
    ).toEqual([]);
  });

  it("notifies no one on an event without guests", () => {
    expect(guestsNotifiedOnDelete(createMockEvent(), calendar)).toEqual([]);
  });
});

describe("guestNotifiedDeletedMessage", () => {
  it("names one or two guests and counts more", () => {
    expect(guestNotifiedDeletedMessage(["Ada"])).toBe(
      "Deleted. Ada was notified.",
    );
    expect(guestNotifiedDeletedMessage(["Ada", "Bo"])).toBe(
      "Deleted. Ada and Bo were notified.",
    );
    expect(guestNotifiedDeletedMessage(["Ada", "Bo", "Cy"])).toBe(
      "Deleted. 3 guests were notified.",
    );
  });
});
