import {
  ONBOARDING_SURFACE_PRIORITY,
  type OnboardingSurfaceFlags,
  type OnboardingSurfaceKind,
  selectActiveSurface,
  shouldShowPointerHint,
} from "@web/components/RootShell/onboarding-surface";
import { describe, expect, it } from "bun:test";

const none = (): OnboardingSurfaceFlags =>
  Object.fromEntries(
    ONBOARDING_SURFACE_PRIORITY.map((kind) => [kind, false]),
  ) as OnboardingSurfaceFlags;

const only = (kind: OnboardingSurfaceKind): OnboardingSurfaceFlags => ({
  ...none(),
  [kind]: true,
});

describe("selectActiveSurface", () => {
  it("returns null when nothing is eligible", () => {
    expect(selectActiveSurface(none())).toBeNull();
  });

  for (const kind of ONBOARDING_SURFACE_PRIORITY) {
    it(`selects ${kind} when it is the only eligible surface`, () => {
      expect(selectActiveSurface(only(kind))).toBe(kind);
    });
  }

  for (
    let index = 0;
    index < ONBOARDING_SURFACE_PRIORITY.length - 1;
    index += 1
  ) {
    const higher = ONBOARDING_SURFACE_PRIORITY[index];
    const lower = ONBOARDING_SURFACE_PRIORITY[index + 1];
    it(`prefers ${higher} over ${lower}`, () => {
      const flags = { ...none(), [higher]: true, [lower]: true };
      expect(selectActiveSurface(flags)).toBe(higher);
    });
  }
});

describe("shouldShowPointerHint", () => {
  it("shows the hint in its own slot", () => {
    expect(shouldShowPointerHint(only("pointerHint"))).toBe(true);
  });

  it("hides when the hint has nothing to show", () => {
    expect(shouldShowPointerHint(only("firstEventPrompt"))).toBe(false);
  });

  it("shows beside the first-event card a new visitor always has up", () => {
    const flags = { ...none(), firstEventPrompt: true, pointerHint: true };
    expect(selectActiveSurface(flags)).toBe("firstEventPrompt");
    expect(shouldShowPointerHint(flags)).toBe(true);
  });

  for (const kind of ONBOARDING_SURFACE_PRIORITY) {
    if (kind === "pointerHint" || kind === "firstEventPrompt") continue;
    it(`stays hidden while ${kind} owns the screen`, () => {
      const flags = { ...none(), [kind]: true, pointerHint: true };
      expect(shouldShowPointerHint(flags)).toBe(false);
    });
  }
});
