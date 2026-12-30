import { type RefObject, useEffect, useRef } from "react";

const GESTURE_IDLE_MS = 180;
const NAVIGATION_THRESHOLD_PX = 60;
const NEW_SWIPE_DELTA_JUMP_PX = 10;
const MOMENTUM_DEAD_PX = 8;

type HorizontalNavigationOptions = {
  containerRef: RefObject<HTMLElement | null>;
  onNext: () => void;
  onPrevious: () => void;
  /**
   * Vertical scrolling pages too, for a view with nothing to scroll (Month).
   * Areas that can still scroll keep the gesture.
   */
  vertical?: boolean;
};

const canScrollHorizontally = (
  target: EventTarget | null,
  container: HTMLElement,
  deltaX: number,
) => {
  let element = target instanceof HTMLElement ? target : null;

  while (element && element !== container) {
    const maxScrollLeft = element.scrollWidth - element.clientWidth;
    if (
      maxScrollLeft > 0 &&
      (deltaX > 0 ? element.scrollLeft < maxScrollLeft : element.scrollLeft > 0)
    ) {
      return true;
    }
    element = element.parentElement;
  }

  return false;
};

// Either way, not only toward the wheel: reaching the end of a scrolling grid
// must not suddenly turn the page.
const canScrollVertically = (
  target: EventTarget | null,
  container: HTMLElement,
) => {
  let element = target instanceof HTMLElement ? target : null;
  while (element && element !== container) {
    if (
      element.scrollHeight > element.clientHeight &&
      /auto|scroll/.test(getComputedStyle(element).overflowY)
    )
      return true;
    element = element.parentElement;
  }
  return false;
};

export const useHorizontalNavigation = ({
  containerRef,
  onNext,
  onPrevious,
  vertical = false,
}: HorizontalNavigationOptions) => {
  const callbacksRef = useRef({ onNext, onPrevious });

  useEffect(() => {
    callbacksRef.current = { onNext, onPrevious };
  }, [onNext, onPrevious]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let accumulatedDelta = 0;
    let hasNavigated = false;
    let lastDelta = 0;
    let lastTime = 0;

    const resetGesture = () => {
      accumulatedDelta = 0;
      hasNavigated = false;
      lastDelta = 0;
    };

    const handleWheel = (event: WheelEvent) => {
      const isHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = isHorizontal ? event.deltaX : event.deltaY;
      if (
        event.ctrlKey ||
        event.metaKey ||
        delta === 0 ||
        (isHorizontal
          ? canScrollHorizontally(event.target, container, delta)
          : !vertical || canScrollVertically(event.target, container))
      ) {
        return;
      }

      event.preventDefault();
      // Measured on the events, not with a timer: turning the page can keep the
      // browser busy past the idle gap, and a timer firing then made the rest
      // of the same swipe count as new ones and skip several pages.
      if (event.timeStamp - lastTime > GESTURE_IDLE_MS) resetGesture();
      lastTime = event.timeStamp;

      // Trackpad momentum events keep firing (< idle gap apart) long after the
      // fingers lift, so the idle timer alone never releases the gesture lock.
      // Momentum never reverses direction, so a sign flip is always a new
      // swipe. A magnitude jump only counts as one once the tail has decayed
      // to a crawl — a jump right after navigating is just the same swipe
      // still accelerating. A re-swipe mid-tail in the same direction is
      // indistinguishable from momentum and stays swallowed.
      const isNewSwipe =
        hasNavigated &&
        (Math.sign(delta) !== Math.sign(lastDelta) ||
          (Math.abs(lastDelta) <= MOMENTUM_DEAD_PX &&
            Math.abs(delta) > Math.abs(lastDelta) + NEW_SWIPE_DELTA_JUMP_PX));
      if (isNewSwipe) {
        resetGesture();
      }
      lastDelta = delta;

      if (hasNavigated) return;

      accumulatedDelta += delta;
      if (Math.abs(accumulatedDelta) < NAVIGATION_THRESHOLD_PX) return;

      hasNavigated = true;
      const navigate =
        accumulatedDelta > 0
          ? callbacksRef.current.onNext
          : callbacksRef.current.onPrevious;
      navigate();
    };

    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      container.removeEventListener("wheel", handleWheel);
    };
  }, [containerRef, vertical]);
};
