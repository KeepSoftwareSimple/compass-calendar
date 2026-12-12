import {
  reflectionInviteAccountOldEnough,
  reflectionInviteChromeAllowsPitch,
} from "@web/components/ReflectionInvite/reflection-invite-eligibility.util";
import { describe, expect, it } from "bun:test";

describe("reflectionInviteAccountOldEnough", () => {
  const nowMs = Date.parse("2026-02-08T12:00:00.000Z");

  it("requires at least seven days since sign-up", () => {
    expect(
      reflectionInviteAccountOldEnough("2026-02-07T12:00:00.000Z", nowMs),
    ).toBe(false);
    expect(
      reflectionInviteAccountOldEnough("2026-02-01T12:00:00.000Z", nowMs),
    ).toBe(true);
  });

  it("fails closed when sign-up time is unknown", () => {
    expect(reflectionInviteAccountOldEnough(null, nowMs)).toBe(false);
    expect(reflectionInviteAccountOldEnough(undefined, nowMs)).toBe(false);
    expect(reflectionInviteAccountOldEnough("not-a-date", nowMs)).toBe(false);
  });
});

describe("reflectionInviteChromeAllowsPitch", () => {
  it("blocks during guest meeting setup, sign-up handoff, or open settings", () => {
    expect(
      reflectionInviteChromeAllowsPitch({
        guestMeetingSetupActive: true,
        closedForGuestAuthHandoff: false,
        isSettingsOpen: true,
      }),
    ).toBe(false);
    expect(
      reflectionInviteChromeAllowsPitch({
        guestMeetingSetupActive: false,
        closedForGuestAuthHandoff: true,
        isSettingsOpen: false,
      }),
    ).toBe(false);
    expect(
      reflectionInviteChromeAllowsPitch({
        guestMeetingSetupActive: false,
        closedForGuestAuthHandoff: false,
        isSettingsOpen: true,
      }),
    ).toBe(false);
    expect(
      reflectionInviteChromeAllowsPitch({
        guestMeetingSetupActive: false,
        closedForGuestAuthHandoff: false,
        isSettingsOpen: false,
      }),
    ).toBe(true);
  });
});
