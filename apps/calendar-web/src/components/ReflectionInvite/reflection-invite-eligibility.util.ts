const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Fail closed when signup time is missing or unparsable. */
export function reflectionInviteAccountOldEnough(
  signedUpAt: string | undefined | null,
  nowMs = Date.now(),
): boolean {
  if (!signedUpAt) return false;
  const signedUpMs = Date.parse(signedUpAt);
  if (Number.isNaN(signedUpMs)) return false;
  return nowMs - signedUpMs >= SEVEN_DAYS_MS;
}

export function reflectionInviteChromeAllowsPitch(input: {
  guestMeetingSetupActive: boolean;
  closedForGuestAuthHandoff: boolean;
  isSettingsOpen: boolean;
}): boolean {
  return (
    !input.guestMeetingSetupActive &&
    !input.closedForGuestAuthHandoff &&
    !input.isSettingsOpen
  );
}
