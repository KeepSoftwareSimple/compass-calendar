import { CheckIcon } from "@phosphor-icons/react/dist/csr/Check";
import classNames from "classnames";
import { type FC, useEffect, useState } from "react";
import { KEYMAP } from "@core/shortcuts/keymap";
import { track } from "@web/auth/posthog/track";
import { ShortcutKeycap } from "@web/components/Shortcuts/ShortcutKeycap";
import {
  selectDraftId,
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { writeEventJumpCoachLearned } from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import { pointerHintActions } from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { useEventJumpStore } from "@web/shortcuts/shift-hint/event-jump.store";
import { useEventJumpLabelProgress } from "@web/shortcuts/shift-hint/useEventJumpLabelProgress";

const EVENT_JUMP_COACH_CELEBRATION_MS = 1800;

/** The key that flashes every event's jump key, from the binding that owns
 * it, so this copy cannot name a key the shortcut no longer uses. */
const EVENT_JUMP_KEY = KEYMAP.eventJump.bareLetter;

const stepClassName = (index: number, progress: number): string =>
  index < progress
    ? "border-accent bg-accent text-on-accent"
    : index === progress
      ? "c-keycap-next"
      : "";

/**
 * Walks a first-time clicker through opening the clicked event from the
 * keyboard: type its jump label, then Enter. Typed keys light up and the next
 * one pulses.
 */
export const EventJumpCoach: FC = () => {
  const label = useEventJumpStore((state) => state.pointerHintKey);
  const eventId = useEventJumpStore((state) => state.pointerHintEventId);
  const openFormId = useDraftStore((state) =>
    selectIsEventFormOpen(state) ? selectDraftId(state) : undefined,
  );
  const [celebrating, setCelebrating] = useState(false);
  const typed = useEventJumpLabelProgress(label, !celebrating);

  // Jump mode ended (Esc, blur, typing elsewhere): nothing left to coach.
  useEffect(() => {
    if (!label && !celebrating) pointerHintActions.hide();
  }, [label, celebrating]);

  useEffect(() => {
    if (celebrating || !eventId || openFormId !== eventId) return;
    if (label && typed === label) {
      writeEventJumpCoachLearned();
      track("event_jump_coach_completed", { label });
      setCelebrating(true);
    } else {
      pointerHintActions.hide();
    }
  }, [openFormId, eventId, label, typed, celebrating]);

  useEffect(() => {
    if (!celebrating) return;
    const timer = setTimeout(
      () => pointerHintActions.hide(),
      EVENT_JUMP_COACH_CELEBRATION_MS,
    );
    return () => clearTimeout(timer);
  }, [celebrating]);

  if (celebrating) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="c-level-pulse inline-flex rounded-full bg-accent p-0.5 text-on-accent">
          <CheckIcon aria-hidden size={12} weight="bold" />
        </span>
        Nice. That's the keyboard way.
      </span>
    );
  }

  if (!label) return null;

  const progress = label.startsWith(typed) ? typed.length : 0;
  const steps = [...label.split(""), "Enter"];
  const spokenLabel = label.split("").join(" ");
  const nextStep = steps[progress];

  return (
    <span className="flex flex-col gap-1">
      <span aria-hidden className="inline-flex flex-wrap items-center gap-1">
        Type
        {label.split("").map((key, index) => (
          <ShortcutKeycap
            // biome-ignore lint/suspicious/noArrayIndexKey: labels repeat characters; position is the identity
            key={`${key}-${index}`}
            className={classNames(
              "transition-colors",
              stepClassName(index, progress),
            )}
            keyToken={key}
          />
        ))}
        then
        <ShortcutKeycap
          className={classNames(
            "transition-colors",
            stepClassName(label.length, progress),
          )}
          keyToken="Enter"
        />
        to open it.
      </span>
      <span
        aria-hidden
        className="inline-flex flex-wrap items-center gap-1 text-text-muted text-xs"
      >
        Anytime:
        <ShortcutKeycap keyToken={EVENT_JUMP_KEY} />
        shows every event's jump key,
        <ShortcutKeycap keyToken="Esc" />
        hides them.
      </span>
      <span className="sr-only">
        {`Type ${spokenLabel}, then Enter, to open it. `}
        {progress > 0 ? `Next: ${nextStep}. ` : ""}
        {`Anytime, press ${EVENT_JUMP_KEY} to show every event's jump key and Escape to hide them.`}
      </span>
    </span>
  );
};
