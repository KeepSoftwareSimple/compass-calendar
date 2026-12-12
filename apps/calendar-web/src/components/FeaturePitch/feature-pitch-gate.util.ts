import { BILLING_PLAN } from "@core/constants/billing.constants";
import { getFirstEventDone } from "@web/components/FirstEventPrompt/first-event.storage";
import { type OnboardingSurfaceKind } from "@web/components/RootShell/onboarding-surface";
import { hasSeenShortcutShowcase } from "@web/components/ShortcutShowcase/showcase.storage";
import { hasSeenWelcome } from "@web/components/WelcomeModal/welcome.modal.util";
import {
  readShortcutUsageProfile,
  type ShortcutUsageProfile,
} from "@web/shortcuts/tips/shortcut-personalization.storage";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Feature promos and teaching cards that compete for attention (not toasts or billing banners). */
export const FEATURE_PITCH_PRIORITY = [
  "firstEventPrompt",
  "connectCalendarPrompt",
  "pointerHint",
  "shortcutShowcase",
  "welcomeModal",
  "welcomeGuide",
  "localModeConnect",
  "meetingPageNudge",
  "reflectionInvite",
] as const;

export type FeaturePitchKind = (typeof FEATURE_PITCH_PRIORITY)[number];

export type FeaturePitchChromeInput = {
  isAuthModalOpen: boolean;
  isSettingsOpen: boolean;
  isAboutOpen: boolean;
  guestMeetingSetupActive: boolean;
  closedForGuestAuthHandoff: boolean;
  activeOnboardingSurface: OnboardingSurfaceKind | null;
  isWelcomeGuideOpen: boolean;
  welcomeModalEligible: boolean;
  isWelcomeFirstVisitOpen: boolean;
  isShortcutShowcaseActive: boolean;
  showcaseInProgress: boolean;
  checkoutRequested: boolean;
  isCheckoutCelebration: boolean;
  billingGateOpen: boolean;
  /** When false, the welcome takeover may still be queued for anonymous visitors. */
  showCalendarOnboarding: boolean;
  authenticated: boolean;
};

/** True while onboarding, auth/settings chrome, or a blocking takeover owns the screen. */
export function isFeaturePitchChromeBlocked(
  input: FeaturePitchChromeInput,
): boolean {
  if (input.isAuthModalOpen || input.isSettingsOpen || input.isAboutOpen) {
    return true;
  }
  if (input.guestMeetingSetupActive || input.closedForGuestAuthHandoff) {
    return true;
  }
  if (
    input.checkoutRequested ||
    input.isCheckoutCelebration ||
    input.billingGateOpen
  ) {
    return true;
  }
  if (input.activeOnboardingSurface !== null) {
    return true;
  }
  if (input.isWelcomeGuideOpen) {
    return true;
  }
  if (input.isShortcutShowcaseActive || input.showcaseInProgress) {
    return true;
  }
  if (input.welcomeModalEligible) {
    return true;
  }
  if (
    input.showCalendarOnboarding &&
    !input.authenticated &&
    !hasSeenWelcome()
  ) {
    return true;
  }
  if (input.isWelcomeFirstVisitOpen) {
    return true;
  }
  return false;
}

export function hasWeekCalendarEngagement(
  profile: ShortcutUsageProfile = readShortcutUsageProfile(),
): boolean {
  const usage = profile.actions["calendar.week_nav"];
  return (usage?.invocations ?? 0) > 0;
}

export function accountAgeMsFromTrialEnd(
  trialEndsAt: string | null,
  trialLengthDays: number,
  nowMs: number,
): number | null {
  if (!trialEndsAt) return null;
  const trialEndMs = Date.parse(trialEndsAt);
  if (Number.isNaN(trialEndMs)) return null;
  const signedUpAtMs = trialEndMs - trialLengthDays * 86_400_000;
  return nowMs - signedUpAtMs;
}

export type ReflectionInviteEngagementInput = {
  nowMs: number;
  hasSeenShortcutShowcase: boolean;
  firstEventDone: boolean;
  hasWeekCalendarEngagement: boolean;
  trialEndsAt: string | null;
  trialLengthDays: number;
};

/** Weekly reflections pitch only after real calendar use, not right after sign-up. */
export function reflectionInviteEstablishedUserEligible(
  input: ReflectionInviteEngagementInput,
): boolean {
  if (!input.hasSeenShortcutShowcase || !input.firstEventDone) {
    return false;
  }
  if (!input.hasWeekCalendarEngagement) {
    return false;
  }
  const ageMs = accountAgeMsFromTrialEnd(
    input.trialEndsAt,
    input.trialLengthDays,
    input.nowMs,
  );
  if (ageMs !== null) {
    return ageMs >= SEVEN_DAYS_MS;
  }
  return true;
}

export function readReflectionInviteEngagementDefaults(
  nowMs = Date.now(),
): Omit<ReflectionInviteEngagementInput, "trialEndsAt" | "trialLengthDays"> {
  return {
    nowMs,
    hasSeenShortcutShowcase: hasSeenShortcutShowcase(),
    firstEventDone: getFirstEventDone() !== null,
    hasWeekCalendarEngagement: hasWeekCalendarEngagement(),
  };
}

/** Highest-priority pitch that wants to show, or null. */
export function selectActiveFeaturePitch(
  candidates: Partial<Record<FeaturePitchKind, boolean>>,
): FeaturePitchKind | null {
  for (const kind of FEATURE_PITCH_PRIORITY) {
    if (candidates[kind]) return kind;
  }
  return null;
}

export function mayShowFeaturePitch(
  kind: FeaturePitchKind,
  chrome: FeaturePitchChromeInput,
  candidates: Partial<Record<FeaturePitchKind, boolean>>,
): boolean {
  if (isFeaturePitchChromeBlocked(chrome)) return false;
  if (!candidates[kind]) return false;
  return selectActiveFeaturePitch(candidates) === kind;
}

/** True when chrome is blocked or a higher-priority pitch is live. */
export function isLowerPriorityFeaturePitchBlocked(
  kind: FeaturePitchKind,
  chrome: FeaturePitchChromeInput,
  live: Partial<Record<FeaturePitchKind, boolean>>,
): boolean {
  if (isFeaturePitchChromeBlocked(chrome)) return true;
  const kindIndex = FEATURE_PITCH_PRIORITY.indexOf(kind);
  for (let index = 0; index < kindIndex; index += 1) {
    const higher = FEATURE_PITCH_PRIORITY[index];
    if (live[higher]) return true;
  }
  return false;
}

export const DEFAULT_TRIAL_LENGTH_DAYS = BILLING_PLAN.TRIAL_LENGTH_DAYS;
