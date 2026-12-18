import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { attachDateJumpKeys } from "@web/shortcuts/date-jump/attach-date-jump-keys";
import { isFloatingLayerOpen } from "@web/shortcuts/floating-layer";
import {
  canQuickTimeBufferGrow,
  isMeridiemKey,
  resolveQuickTimeStart,
} from "@web/shortcuts/quick-time/quick-time.util";
import { DIGIT_AMBIGUOUS_COMMIT_MS } from "@web/shortcuts/shift-hint/assign-shift-hint-keys";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";

const ORIENT = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
} as const;
const isDigit = (key: string) => /^[0-9]$/.test(key);
type Move = (days: -7 | -1 | 1 | 7) => void;
const LONGEST_MONTH_DAYS = 31;

export function useMonthKeys({
  isFormOpen,
  isPickingRange,
  isAgendaOpen,
  selected,
  maxDay,
  agendaLength,
  dayEventCount,
  activeCalendarFocus,
  isAgendaTarget,
  onPage,
  onStep,
  onRowEdge,
  onOpenDate,
  onJumpDate,
  onJumpEvent,
  onGridEvent,
  onStepEvent,
  onCloseAgenda,
  onCreateAt,
}: {
  isFormOpen: boolean;
  isPickingRange: boolean;
  isAgendaOpen: boolean;
  selected: Dayjs;
  maxDay: number;
  agendaLength: number;
  dayEventCount: number;
  activeCalendarFocus: () => boolean;
  isAgendaTarget: (target: EventTarget | null) => boolean;
  onPage: (direction: -1 | 1) => void;
  onStep: Move;
  onRowEdge: (edge: "start" | "end") => void;
  onOpenDate: () => void;
  onJumpDate: (day: number) => void;
  onJumpEvent: (index: number) => void;
  onGridEvent: (index: number) => void;
  onStepEvent: (direction: -1 | 1) => void;
  onCloseAgenda: () => void;
  onCreateAt: (start: Dayjs) => void;
}) {
  const [dayJump, setDayJump] = useState(false);
  const [announcement, announce] = useState("");
  const [typedTime, setTypedTime] = useState("");
  const jumpDigits = useRef("");
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timeDigits = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTime = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    timeDigits.current = "";
    setTypedTime("");
  };
  const clearJumpTimer = () => {
    if (jumpTimer.current !== null) clearTimeout(jumpTimer.current);
    jumpTimer.current = null;
  };
  const resetJump = () => {
    clearJumpTimer();
    jumpDigits.current = "";
    setDayJump(false);
  };
  // The window listener and its commit timer outlive the render that
  // registered them, so they read the newest month and callback here.
  const latest = useRef({ maxDay, onJumpDate });
  latest.current = { maxDay, onJumpDate };
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
      if (jumpTimer.current !== null) clearTimeout(jumpTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (!isPickingRange) return;
    if (timer.current !== null) clearTimeout(timer.current);
    if (jumpTimer.current !== null) clearTimeout(jumpTimer.current);
    timer.current = null;
    jumpTimer.current = null;
    timeDigits.current = "";
    jumpDigits.current = "";
    setTypedTime("");
    setDayJump(false);
  }, [isPickingRange]);
  useEffect(() => {
    if (!isFormOpen) return;
    if (jumpTimer.current !== null) clearTimeout(jumpTimer.current);
    jumpTimer.current = null;
    jumpDigits.current = "";
    setDayJump(false);
  }, [isFormOpen]);
  const commitTime = (
    typed: string,
    target: "grid" | "agenda" | null = null,
  ) => {
    resetTime();
    if (
      !activeCalendarFocus() ||
      isPickingRange ||
      isAppLocked() ||
      isFloatingLayerOpen()
    )
      return;
    if (target && /^[1-9]\d*$/.test(typed)) {
      const count = target === "agenda" ? agendaLength : dayEventCount;
      const index = Number(typed) - 1;
      if (index < count) {
        if (target === "agenda") onJumpEvent(index);
        else onGridEvent(index);
        return;
      }
    }
    const start = resolveQuickTimeStart(typed, selected);
    if (start) onCreateAt(start);
    else announce("That isn’t a valid time.");
  };

  useAppShortcut(
    "F",
    () => {
      if (
        !activeCalendarFocus() ||
        isFormOpen ||
        isPickingRange ||
        isFloatingLayerOpen()
      )
        return;
      resetTime();
      clearJumpTimer();
      jumpDigits.current = "";
      setDayJump(true);
      announce("Date jump. Type a day of the month to focus it.");
    },
    { preventDefault: false, stopPropagation: false },
  );

  // Date jump owns the keyboard until it ends, wherever focus sits. Keys
  // pressed with focus on the page body never reach the Month wrapper, which
  // left typed days unanswered and Esc unable to leave the mode.
  // biome-ignore lint/correctness/useExhaustiveDependencies: resetJump and announce only touch refs and state setters.
  useEffect(() => {
    if (!dayJump) return;
    const commit = () => {
      const day = Number(jumpDigits.current);
      jumpDigits.current = "";
      clearJumpTimer();
      setDayJump(false);
      if (day < 1 || day > latest.current.maxDay) {
        announce("That date isn’t in this month.");
        return;
      }
      latest.current.onJumpDate(day);
    };
    return attachDateJumpKeys({
      onDigit: (digit) => {
        clearJumpTimer();
        jumpDigits.current += digit;
        const typed = Number(jumpDigits.current);
        // Wait on 0-3 the same way in every month, so "31" in February
        // reads as one wrong day, not day 3 and then a stray 1.
        if (
          jumpDigits.current.length === 1 &&
          typed * 10 <= LONGEST_MONTH_DAYS
        ) {
          jumpTimer.current = setTimeout(commit, DIGIT_AMBIGUOUS_COMMIT_MS);
        } else commit();
      },
      onExit: () => {
        resetJump();
        announce("Date jump off.");
      },
      onLeave: resetJump,
    });
  }, [dayJump]);

  const handleCalendarKey = (reactEvent: ReactKeyboardEvent<HTMLElement>) => {
    const event = reactEvent.nativeEvent;
    if (
      event.defaultPrevented ||
      event.isComposing ||
      isEditableKeyboardTarget(event) ||
      isFormOpen ||
      isAppLocked() ||
      isFloatingLayerOpen() ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      !activeCalendarFocus()
    )
      return;
    const key = event.key.toLowerCase();
    const targetAtKeydown = document.activeElement;
    const inAgenda = isAgendaTarget(event.target);
    const numberTarget = inAgenda
      ? "agenda"
      : event.target instanceof HTMLElement &&
          event.target.getAttribute("role") === "gridcell"
        ? "grid"
        : null;
    const claim = () => {
      reactEvent.preventDefault();
      reactEvent.stopPropagation();
    };

    if (key === "escape" && (timeDigits.current || isAgendaOpen)) {
      claim();
      if (timeDigits.current) resetTime();
      else onCloseAgenda();
      return;
    }
    if (isDigit(key) || (isMeridiemKey(key) && timeDigits.current)) {
      claim();
      if (timer.current !== null) clearTimeout(timer.current);
      const next = timeDigits.current + key;
      timeDigits.current = next;
      setTypedTime(next);
      const count = numberTarget === "agenda" ? agendaLength : dayEventCount;
      const couldBeNumber =
        numberTarget && /^[1-9]\d*$/.test(next) && Number(next) <= count;
      if (
        isMeridiemKey(key) ||
        (!couldBeNumber && !canQuickTimeBufferGrow(next))
      ) {
        commitTime(next, numberTarget);
      } else
        timer.current = setTimeout(() => {
          if (document.activeElement !== targetAtKeydown) resetTime();
          else commitTime(next, numberTarget);
        }, DIGIT_AMBIGUOUS_COMMIT_MS);
      return;
    }
    if (key === "enter" && timeDigits.current) {
      claim();
      commitTime(timeDigits.current, numberTarget);
      return;
    }
    if (!inAgenda && (key === "pageup" || key === "pagedown")) {
      claim();
      resetTime();
      resetJump();
      onPage(key === "pageup" ? -1 : 1);
      return;
    }
    if (
      (key === "home" || key === "end") &&
      event.target instanceof HTMLElement &&
      event.target.getAttribute("role") === "gridcell"
    ) {
      claim();
      resetTime();
      resetJump();
      onRowEdge(key === "home" ? "start" : "end");
      return;
    }
    const step = ORIENT[event.key as keyof typeof ORIENT];
    if (step) {
      if (inAgenda && step !== -7 && step !== 7) return;
      claim();
      resetTime();
      if (inAgenda) onStepEvent(step < 0 ? -1 : 1);
      else {
        resetJump();
        onStep(step);
      }
      return;
    }
    if (
      (key === "enter" || key === " ") &&
      event.target instanceof HTMLElement &&
      event.target.getAttribute("role") === "gridcell"
    ) {
      claim();
      resetTime();
      resetJump();
      onOpenDate();
    }
  };
  return { announcement, dayJump, handleCalendarKey, resetJump, typedTime };
}
