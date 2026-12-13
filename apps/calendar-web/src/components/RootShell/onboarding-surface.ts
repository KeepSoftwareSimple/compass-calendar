/** Ordered onboarding/teaching surfaces; highest priority first. */
export const ONBOARDING_SURFACE_PRIORITY = [
  "billingGate",
  "checkoutCelebration",
  "welcomeModal",
  "shortcutShowcase",
  "welcomeGuide",
  "connectCalendarPrompt",
  "firstEventPrompt",
  "pointerHint",
] as const;

export type OnboardingSurfaceKind =
  (typeof ONBOARDING_SURFACE_PRIORITY)[number];

export type OnboardingSurfaceFlags = Record<OnboardingSurfaceKind, boolean>;

/** Returns the highest-priority surface that wants the screen, or null. */
export function selectActiveSurface(
  flags: OnboardingSurfaceFlags,
): OnboardingSurfaceKind | null {
  for (const kind of ONBOARDING_SURFACE_PRIORITY) {
    if (flags[kind]) return kind;
  }
  return null;
}

/**
 * Surfaces the pointer hint can paint beside. The hint sits top-center and the
 * first-event card sits in the bottom notice stack, so neither covers the
 * other. Every brand-new visitor has that card up, so without this they never
 * see the event-click coach or any other click tip.
 */
const POINTER_HINT_COMPANIONS: ReadonlySet<OnboardingSurfaceKind> = new Set([
  "firstEventPrompt",
]);

/** Whether the pointer hint paints: in its own slot, or beside a companion. */
export function shouldShowPointerHint(flags: OnboardingSurfaceFlags): boolean {
  if (!flags.pointerHint) return false;
  const active = selectActiveSurface(flags);
  return (
    active === "pointerHint" ||
    (active !== null && POINTER_HINT_COMPANIONS.has(active))
  );
}
