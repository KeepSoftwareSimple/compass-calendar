import {
  appendLinkToDescription,
  formatLinkText,
  getEventLinks,
  normalizeLinkInput,
} from "@web/events/event-links.util";
import { describe, expect, it } from "bun:test";

describe("getEventLinks", () => {
  it("lists the meeting link first, then location and description links, once each", () => {
    expect(
      getEventLinks({
        conference: {
          url: "https://meet.google.com/abc",
          label: "Google Meet",
        },
        location: "https://zoom.us/j/1",
        description:
          '<p>Agenda <a href="https://docs.example.com/a?x=1&amp;y=2">doc</a></p><p>https://meet.google.com/abc</p>',
      }),
    ).toEqual([
      { url: "https://meet.google.com/abc", label: "Google Meet" },
      { url: "https://zoom.us/j/1", label: null },
      { url: "https://docs.example.com/a?x=1&y=2", label: null },
    ]);
  });

  it("ignores a place as the location and plain-text descriptions without links", () => {
    expect(
      getEventLinks({ location: "Blue Bottle, Oakland", description: "Lunch" }),
    ).toEqual([]);
  });

  it("leaves out a booking's own cancel and reschedule links", () => {
    expect(
      getEventLinks({
        description:
          '<a href="https://www.compasscalendar.com/meet/cancel/abc?token=t">Cancel</a> <a href="https://compasscalendar.com/meet/host/reschedule?token=t">Reschedule</a> https://zoom.us/j/9.',
      }),
    ).toEqual([{ url: "https://zoom.us/j/9", label: null }]);
  });

  it("leaves out the Compass Meetings footer link on a booked event", () => {
    expect(
      getEventLinks({
        conference: {
          url: "https://meet.google.com/abc-defg-hij",
          label: "Google Meet",
        },
        description:
          '<a href="https://www.compasscalendar.com/meet/cancel/abc?token=t">Cancel</a> | <a href="https://www.compasscalendar.com/meet/reschedule/abc?token=t">Reschedule</a><br><br>Booked with Compass Meetings. <a href="https://www.compasscalendar.com/meet?utm_source=compass_meet&amp;utm_medium=invite&amp;utm_campaign=booked_with">Make your own free booking page</a>',
      }),
    ).toEqual([
      { url: "https://meet.google.com/abc-defg-hij", label: "Google Meet" },
    ]);
  });

  it("keeps a plain link to a Compass meeting page", () => {
    expect(
      getEventLinks({ description: "https://compasscalendar.com/meet/tyler" }),
    ).toEqual([{ url: "https://compasscalendar.com/meet/tyler", label: null }]);
  });
});

describe("normalizeLinkInput", () => {
  it("accepts links with or without a scheme", () => {
    expect(normalizeLinkInput(" zoom.us/j/1 ")).toBe("https://zoom.us/j/1");
    expect(normalizeLinkInput("http://example.com")).toBe(
      "http://example.com/",
    );
  });

  it("rejects text that isn't a web link", () => {
    expect(normalizeLinkInput("notes")).toBeNull();
    expect(normalizeLinkInput("two words.com")).toBeNull();
    expect(normalizeLinkInput("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkInput("")).toBeNull();
  });
});

describe("formatLinkText", () => {
  it("shows host and path without the scheme, www or query", () => {
    expect(formatLinkText("https://www.zoom.us/j/123?pwd=abc")).toBe(
      "zoom.us/j/123",
    );
    expect(formatLinkText("https://example.com/")).toBe("example.com");
  });
});

describe("appendLinkToDescription", () => {
  it("adds the link as its own line to empty, plain and HTML descriptions", () => {
    expect(appendLinkToDescription("", "https://a.com/?x=1&y=2")).toBe(
      '<p><a href="https://a.com/?x=1&amp;y=2">https://a.com/?x=1&amp;y=2</a></p>',
    );
    expect(appendLinkToDescription("Notes", "https://a.com/")).toBe(
      '<p>Notes</p><p><a href="https://a.com/">https://a.com/</a></p>',
    );
    expect(appendLinkToDescription("<p>Hi</p>", "https://a.com/")).toBe(
      '<p>Hi</p><p><a href="https://a.com/">https://a.com/</a></p>',
    );
  });
});
