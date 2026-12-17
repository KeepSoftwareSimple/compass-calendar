import { useEffect } from "react";
import { attachPointerIntentTracker } from "@web/views/Week/pointer-intent/attachPointerIntentTracker";
import { type EmptyGridPointerTarget } from "@web/views/Week/pointer-intent/grid-pointer-target";

/** Capture-phase pointer intent on calendar week and day routes. */
export function useAttachPointerIntentTracker(
  createAt?: (target: EmptyGridPointerTarget) => boolean,
): void {
  useEffect(
    () => (createAt ? attachPointerIntentTracker(createAt) : undefined),
    [createAt],
  );
}
