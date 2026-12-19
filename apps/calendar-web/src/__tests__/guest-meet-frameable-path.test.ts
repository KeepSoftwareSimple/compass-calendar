import { isFrameableGuestBookingPath } from "../../guest-meet-static-path";
import { describe, expect, it } from "bun:test";

describe("isFrameableGuestBookingPath", () => {
  it.each([
    "/meet/hostuser",
    "/meet/hostuser/",
    "/meet/hostuser?type=2",
    "/meet/confirmed/abc123",
    "/meet/confirmed/abc123?token=t",
  ])("allows framing %s", (pathname) => {
    expect(isFrameableGuestBookingPath(pathname)).toBe(true);
  });

  it.each([
    "/",
    "/meet",
    "/meet/",
    "/meet/cancel",
    "/meet/cancel/abc123",
    "/meet/reschedule/abc123",
    "/meet/confirmed",
    "/meet/hostuser/extra",
    "/meet/confirmed/abc123/extra",
    "/meet//hostuser",
    "/book/hostuser",
    "/day",
    "/meeting/hostuser",
  ])("keeps %s unframed", (pathname) => {
    expect(isFrameableGuestBookingPath(pathname)).toBe(false);
  });
});
