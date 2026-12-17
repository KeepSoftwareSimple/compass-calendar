import { allDayClickIntentContext } from "@web/views/Week/pointer-intent/allday-click-context";
import {
  type EmptyGridPointerTarget,
  gridPointerTargetFromEvent,
} from "@web/views/Week/pointer-intent/grid-pointer-target";
import { pointerIntentActions } from "@web/views/Week/pointer-intent/pointer-intent.actions";

const CLICK_DRAG_THRESHOLD_PX = 8;

/** Day and Week share the same click targeting; action ownership stays in each view. */
export function attachPointerIntentTracker(
  createAt: (target: EmptyGridPointerTarget) => boolean,
): () => void {
  let press: { x: number; y: number; moved: boolean } | null = null;
  const onPointerDown = (event: PointerEvent) => {
    press =
      event.button === 0 && event.isPrimary !== false
        ? { x: event.clientX, y: event.clientY, moved: false }
        : null;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (
      press &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) >=
        CLICK_DRAG_THRESHOLD_PX
    ) {
      press.moved = true;
    }
  };

  const onPointerCancel = () => {
    press = null;
  };

  const onClick = (event: MouseEvent) => {
    const down = press;
    press = null;
    if (
      !down ||
      down.moved ||
      event.defaultPrevented ||
      event.detail <= 0 ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      Math.hypot(event.clientX - down.x, event.clientY - down.y) >=
        CLICK_DRAG_THRESHOLD_PX
    )
      return;

    const target = gridPointerTargetFromEvent(event);
    if (!target || target.kind === "card" || !createAt(target)) return;

    if (
      typeof PointerEvent !== "undefined" &&
      event instanceof PointerEvent &&
      event.pointerType === "touch"
    )
      return;

    if (target.kind === "timed-slot") {
      pointerIntentActions.notify("slot-click", {
        timeKey: target.intent.timeKey ?? "",
        timeLabel: target.intent.timeLabel ?? "",
      });
    } else {
      pointerIntentActions.notify(
        "allday-click",
        allDayClickIntentContext(target.date, window.location.pathname),
      );
    }
  };

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointermove", onPointerMove, true);
  document.addEventListener("click", onClick);
  document.addEventListener("pointercancel", onPointerCancel, true);

  return () => {
    press = null;
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointermove", onPointerMove, true);
    document.removeEventListener("click", onClick);
    document.removeEventListener("pointercancel", onPointerCancel, true);
  };
}
