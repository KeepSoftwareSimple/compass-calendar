import {
  countResendInvitationMessages,
  googleInvitationInboxUrl,
  parseGuestInboxProvider,
  resendEmailMatchesInvitation,
  resendInvitationSearchStartDate,
  resendReceivedEmailsListUrl,
} from "@scripts/commands/booking-uptime-guest-inbox";
import { describe, expect, it } from "bun:test";

describe("parseGuestInboxProvider", () => {
  it("defaults to google", () => {
    expect(parseGuestInboxProvider(undefined)).toBe("google");
    expect(parseGuestInboxProvider("")).toBe("google");
    expect(parseGuestInboxProvider("google")).toBe("google");
  });

  it("accepts resend", () => {
    expect(parseGuestInboxProvider("resend")).toBe("resend");
  });

  it("rejects unknown values", () => {
    expect(() => parseGuestInboxProvider("yahoo")).toThrow(
      "Invalid UPTIME_GUEST_PROVIDER",
    );
    expect(() => parseGuestInboxProvider("microsoft")).toThrow(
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

describe("resend invitation search", () => {
  const guest = "uptime-guest@mail.compasscalendar.com";
  const runName = "Compass uptime abc";

  it("bounds the list URL to the guest and a recent start date", () => {
    const url = resendReceivedEmailsListUrl({
      guestEmail: guest,
      startDate: "2026-12-14",
    });
    expect(url.pathname).toBe("/emails/receiving");
    expect(url.searchParams.get("to")).toBe(guest);
    expect(url.searchParams.get("start_date")).toBe("2026-12-14");
    expect(url.searchParams.get("limit")).toBe("100");
  });

  it("uses a rolling UTC window for recent inbound mail", () => {
    expect(
      resendInvitationSearchStartDate(new Date("2026-12-16T15:30:00.000Z")),
    ).toBe("2026-12-15");
  });

  it("matches subject, recipient, and calendar attachments", () => {
    const invitation = {
      id: "1",
      to: [guest],
      subject: `Invitation: ${runName}`,
      attachments: [{ filename: "invite.ics", content_type: "text/calendar" }],
    };
    expect(resendEmailMatchesInvitation(invitation, guest, runName)).toBe(true);
    expect(
      resendEmailMatchesInvitation(
        { ...invitation, attachments: [{ filename: "notes.txt" }] },
        guest,
        runName,
      ),
    ).toBe(false);
    expect(
      resendEmailMatchesInvitation(
        { ...invitation, subject: "Other meeting" },
        guest,
        runName,
      ),
    ).toBe(false);
    expect(
      resendEmailMatchesInvitation(
        { ...invitation, to: ["other@mail.compasscalendar.com"] },
        guest,
        runName,
      ),
    ).toBe(false);
  });

  it("counts only matching received emails", () => {
    expect(
      countResendInvitationMessages(
        [
          {
            id: "a",
            to: [guest],
            subject: runName,
            attachments: [{ filename: "a.ics" }],
          },
          {
            id: "b",
            to: [guest],
            subject: runName,
            attachments: [{ content_type: "text/calendar" }],
          },
          {
            id: "c",
            to: [guest],
            subject: runName,
            attachments: [{ filename: "readme.txt" }],
          },
        ],
        guest,
        runName,
      ),
    ).toBe(2);
  });
});
