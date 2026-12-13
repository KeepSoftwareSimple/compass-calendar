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
  isAgendaOpen,
  selected,
  maxDay,
  activeCalendarFocus,
  onStep,
  onOpenDate,
  onJumpDate,
  onJumpEvent,
  onStepEvent,
  onCloseAgenda,
  onCreateAt,
}: {
  isFormOpen: boolean;
  isAgendaOpen: boolean;
  selected: Dayjs;
  maxDay: number;
  activeCalendarFocus: () => boolean;
  onStep: Move;
  onOpenDate: () => void;
  onJumpDate: (day: number) => void;
  onJumpEvent: (index: number) => void;
  onStepEvent: (direction: -1 | 1) => void;
  onCloseAgenda: () => void;
  onCreateAt: (start: Dayjs) => void;
}) {
  const [jump, setJump] = useState<Jump>(null);
  const [announcement, announce] = useState("");
  const [typedTime, setTypedTime] = useState("");
  const jumpDigits = useRef("");
  const timeDigits = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTime = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    timeDigits.current = "";
    setTypedTime("");
  };
  const resetJump = () => {
    jumpDigits.current = "";
    setJump(null);
  };
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const commitTime = (typed: string) => {
    resetTime();
    if (!activeCalendarFocus() || isAppLocked() || isFloatingLayerOpen())
      return;
    const start = resolveQuickTimeStart(typed, selected);
    if (start) onCreateAt(start);
    else announce("That isn’t a valid time.");
  };

  useAppShortcut(
    "F",
    () => {
      if (!activeCalendarFocus() || isFormOpen || isFloatingLayerOpen()) return;
      resetTime();
      jumpDigits.current = "";
      setJump("date");
      announce("Type two digits to jump to a date.");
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
      jumpDigits.current += key;
      if (jumpDigits.current.length < 2) return;
      const index = Number(jumpDigits.current);
      jumpDigits.current = "";
      if (jump === "date") {
        if (index < 1 || index > maxDay) {
          resetJump();
          announce("That date isn’t in this month.");
        } else {
          setJump("event");
          onJumpDate(index);
          announce(
            "Day agenda opened. Type the two-digit label to focus an event.",
          );
        }
      } else {
        onJumpEvent(index - 1);
      }
      return;
    }
    if (isDigit(key) || (isMeridiemKey(key) && timeDigits.current)) {
      claim();
      if (timer.current !== null) clearTimeout(timer.current);
      const next = timeDigits.current + key;
      timeDigits.current = next;
      setTypedTime(next);
      if (isMeridiemKey(key) || !canQuickTimeBufferGrow(next)) commitTime(next);
      else timer.current = setTimeout(() => commitTime(next), 650);
      return;
    }
    if (key === "enter" && timeDigits.current) {
      claim();
      commitTime(timeDigits.current);
      return;
    }
    const step = ORIENT[event.key as keyof typeof ORIENT];
    if (step) {
      claim();
      resetTime();
      if (isAgendaOpen) {
        if (step === -7 || step === 7) onStepEvent(step < 0 ? -1 : 1);
      } else {
        resetJump();
        onStep(step);
      }
      return;
    }
    if (
      key === "enter" &&
      !isAgendaOpen &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      claim();
      resetJump();
      onOpenDate();
    }
  };
  return { announcement, handleCalendarKey, jump, resetJump, typedTime };
}
