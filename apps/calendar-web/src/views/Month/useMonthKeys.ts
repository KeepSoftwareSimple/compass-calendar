import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import { isAppLocked } from "@web/shortcuts/app-lock";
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
type Jump = "date" | "event" | null;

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
  const [jump, setJump] = useState<Jump>(null);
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
    setJump(null);
  };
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
    setJump(null);
  }, [isPickingRange]);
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
      if (agendaLength > 0 && isAgendaTarget(document.activeElement)) {
        setJump("event");
        announce("Type an event’s number to focus it.");
      } else {
        setJump("date");
        announce("Type two digits to jump to a date.");
      }
    },
    { preventDefault: false, stopPropagation: false },
  );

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

    if (key === "escape" && (jump || timeDigits.current || isAgendaOpen)) {
      claim();
      if (jump) resetJump();
      else if (timeDigits.current) resetTime();
      else onCloseAgenda();
      return;
    }
    if (jump && isDigit(key)) {
      claim();
      clearJumpTimer();
      jumpDigits.current += key;
      const index = Number(jumpDigits.current);
      if (jump === "date") {
        if (jumpDigits.current.length < 2) return;
        jumpDigits.current = "";
        if (index < 1 || index > maxDay) {
          resetJump();
          announce("That date isn’t in this month.");
        } else {
          setJump("event");
          onJumpDate(index);
          announce("Day agenda opened. Type an event’s number to focus it.");
        }
      } else {
        const commit = () => {
          jumpDigits.current = "";
          if (index <= agendaLength && index > 0) onJumpEvent(index - 1);
        };
        if (index > 0 && index * 10 <= agendaLength) {
          jumpTimer.current = setTimeout(commit, DIGIT_AMBIGUOUS_COMMIT_MS);
        } else {
          commit();
        }
      }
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
  return { announcement, handleCalendarKey, jump, resetJump, typedTime };
}
