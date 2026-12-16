import {
  countMicrosoftInvitationMessages,
  googleInvitationInboxUrl,
  microsoftInvitationInboxUrl,
  microsoftInvitationMessagesFilter,
  parseGuestInboxProvider,
} from "@scripts/commands/booking-uptime-guest-inbox";
import { describe, expect, it } from "bun:test";

describe("parseGuestInboxProvider", () => {
  it("defaults to google", () => {
    expect(parseGuestInboxProvider(undefined)).toBe("google");
    expect(parseGuestInboxProvider("")).toBe("google");
    expect(parseGuestInboxProvider("google")).toBe("google");
  });

  it("accepts microsoft", () => {
    expect(parseGuestInboxProvider("microsoft")).toBe("microsoft");
  });

  it("rejects unknown values", () => {
    expect(() => parseGuestInboxProvider("yahoo")).toThrow(
      "Invalid UPTIME_GUEST_PROVIDER",
    );
  });
});

describe("googleInvitationInboxUrl", () => {
  it("matches the Gmail invitation query used by the journey", () => {
    const url = googleInvitationInboxUrl("Compass uptime abc");
    expect(url.origin).toBe("https://gmail.googleapis.com");
    expect(url.searchParams.get("q")).toBe('"Compass uptime abc" filename:ics');
  });
});

describe("microsoft invitation search", () => {
  it("escapes apostrophes in the OData filter", () => {
    expect(microsoftInvitationMessagesFilter("guest's run")).toBe(
      "contains(subject,'guest''s run') and hasAttachments eq true",
    );
  });

  it("builds a Graph messages URL with attachment expansion", () => {
    const url = microsoftInvitationInboxUrl("Compass uptime xyz");
    expect(url.pathname).toBe("/v1.0/me/messages");
    expect(url.searchParams.get("$filter")).toBe(
      "contains(subject,'Compass uptime xyz') and hasAttachments eq true",
    );
    expect(url.searchParams.get("$expand")).toContain("attachments");
  });

  it("counts only messages with an ICS attachment", () => {
    expect(
      countMicrosoftInvitationMessages({
        value: [
          {
            attachments: [{ name: "invite.ics", contentType: "text/calendar" }],
          },
          { attachments: [{ name: "notes.txt" }] },
          {
            attachments: [{ contentType: "text/calendar", name: "event.ICS" }],
          },
        ],
      }),
    ).toBe(2);
    expect(countMicrosoftInvitationMessages({ value: [] })).toBe(0);
  });
});
