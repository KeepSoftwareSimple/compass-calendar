import { toVirtualMeetingHref } from "@core/util/conference/to-virtual-meeting-href";

describe("toVirtualMeetingHref", () => {
  it("returns a normalized https href for known conference hosts", () => {
    expect(toVirtualMeetingHref("https://meet.google.com/abc-defg-hij")).toBe(
      "https://meet.google.com/abc-defg-hij",
    );
  });

  it("rejects unknown hosts and non-http schemes", () => {
    expect(toVirtualMeetingHref("https://example.com/meet")).toBeUndefined();
    expect(toVirtualMeetingHref("javascript:alert(1)")).toBeUndefined();
    expect(
      toVirtualMeetingHref("javascript://meet.google.com/%0Aalert(1)"),
    ).toBeUndefined();
    expect(toVirtualMeetingHref("ftp://meet.google.com/abc")).toBeUndefined();
  });
});
