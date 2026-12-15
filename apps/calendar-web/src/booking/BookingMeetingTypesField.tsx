import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import {
  type AdminGetBookingPageResponse,
  type AdminPutBookingPageInput,
  BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH,
  type BookingDurationMinutes,
} from "@core/types/booking.contracts";
import { BOOKING_DURATION_OPTIONS } from "@web/booking/booking.util";
import {
  BOOKING_SELECT_CLASS_NAME,
  BOOKING_TEXT_INPUT_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import { reportBookingLinkCopied } from "@web/booking/booking-link-copy";
import {
  addMeetingType,
  canAddMeetingType,
  canRemoveMeetingType,
  formMeetingTypes,
  meetingTypesPatch,
  removeMeetingType,
  setMeetingTypeDuration,
  setMeetingTypeLabel,
} from "@web/booking/booking-meeting-types.util";
import { bookingFieldAttrs } from "@web/booking/booking-sequence.fields";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";
import { OverlayPanelActionButton } from "@web/components/OverlayPanel/OverlayPanel";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import {
  settingsShortcutAttrs,
  settingsShortcutSelector,
} from "@web/settings/useSettingsShortcuts";
import {
  hasAnyModifier,
  isPlainEnterKey,
} from "@web/shortcuts/keyboard-modifiers.util";

export const MEETING_TYPE_ROW_ATTR = "data-meeting-type-row";
export const MEETING_TYPE_KEYBOARD_HINT_LABEL =
  "Meeting type keyboard shortcuts";
const NAME_CAPTION_ID = "booking-meeting-type-name-caption";
const DURATION_CAPTION_ID = "booking-meeting-type-duration-caption";

const LABEL_INPUT_ID_PREFIX = "booking-meeting-type-label-";
const labelInputId = (id: string) => `${LABEL_INPUT_ID_PREFIX}${id}`;
const NOTICE_PRESETS = [0, 1, 2, 4, 8, 12, 24, 48, 72, 168] as const;
const ADD_TYPE_SELECTOR = settingsShortcutSelector("add-meeting-type");

type Focus = { kind: "label" | "row"; id: string } | { kind: "add" };

/** Where keyboard focus sits within the meeting-type list (not Add type). */
type MeetingTypeKeyboardFocus = "outside" | "row" | "name" | "control";

const isRowDeleteKey = (event: KeyboardEvent<HTMLElement>) =>
  (event.key === "Delete" || event.key === "Backspace") &&
  !hasAnyModifier(event);

// Enter must not commit a name mid-composition (IME candidate selection).
const isEnterKey = (event: KeyboardEvent<HTMLElement>) =>
  isPlainEnterKey(event) && !event.nativeEvent.isComposing;

const isEscapeKey = (event: KeyboardEvent<HTMLElement>) =>
  event.key === "Escape" && !hasAnyModifier(event);

const meetingTypeKeyboardFocus = (
  root: HTMLElement | null,
  target: EventTarget | null,
): MeetingTypeKeyboardFocus => {
  const el = target instanceof HTMLElement ? target : null;
  if (!el || !root?.contains(el)) return "outside";
  if (el.closest(ADD_TYPE_SELECTOR)) return "outside";
  const row = el.closest<HTMLElement>(`[${MEETING_TYPE_ROW_ATTR}]`);
  if (!row) return "outside";
  if (el === row) return "row";
  if (el instanceof HTMLInputElement && el.id.startsWith(LABEL_INPUT_ID_PREFIX))
    return "name";
  return "control";
};

const meetingTypeKeyboardHintText = (
  focus: MeetingTypeKeyboardFocus,
): string => {
  if (focus === "name") {
    return "Enter or Escape returns focus to the type row. Delete and Backspace edit the name only.";
  }
  if (focus === "row") {
    return "Enter edits the name. Delete removes this meeting type.";
  }
  return "Focus the type row (Tab), then Enter edits the name and Delete removes the type.";
};

interface BookingMeetingTypesFieldProps {
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  invalid: boolean;
  savedPage?: Pick<
    AdminGetBookingPageResponse,
    "bookingUrl" | "durationMinutes" | "meetingTypes"
  > | null;
  onChange: (patch: Partial<AdminPutBookingPageInput>) => void;
}

/**
 * One to three meeting types. T adds one (Settings shortcut). On a focused
 * row, Enter edits its name and Delete removes it; Enter or Escape in the name
 * returns to the row. Delete only acts on the row itself, never while typing in
 * its name, so editing text keeps Backspace and Delete. Footer keycaps match
 * the focused control.
 */
export function BookingMeetingTypesField({
  form,
  invalid,
  savedPage,
  onChange,
}: BookingMeetingTypesFieldProps) {
  const types = formMeetingTypes(form);
  const canAdd = canAddMeetingType(form);
  const canRemove = canRemoveMeetingType(form);
  // A save error lands on the first unnamed type, else on type #1's length.
  const errorAnchorIndex = types.findIndex((type) => type.label.trim() === "");
  const rootRef = useRef<HTMLDivElement>(null);
  const [pendingFocus, setPendingFocus] = useState<Focus | null>(null);
  const [keyboardFocus, setKeyboardFocus] =
    useState<MeetingTypeKeyboardFocus>("outside");

  useLayoutEffect(() => {
    if (!pendingFocus) return;
    const root = rootRef.current;
    setPendingFocus(null);
    if (!root) return;
    const target =
      pendingFocus.kind === "add"
        ? root.querySelector<HTMLElement>(ADD_TYPE_SELECTOR)
        : pendingFocus.kind === "label"
          ? root.querySelector<HTMLElement>(
              `#${CSS.escape(labelInputId(pendingFocus.id))}`,
            )
          : root.querySelector<HTMLElement>(
              `[${MEETING_TYPE_ROW_ATTR}="${CSS.escape(pendingFocus.id)}"]`,
            );
    target?.focus();
  }, [pendingFocus]);

  const add = () => {
    const next = addMeetingType(form);
    if (!next) return;
    onChange(next.patch);
    setPendingFocus({ kind: "label", id: next.id });
  };

  const remove = (index: number) => {
    const patch = removeMeetingType(form, index);
    if (!patch) return;
    const remaining = types.filter((_, i) => i !== index);
    const neighbor = remaining[Math.min(index, remaining.length - 1)];
    onChange(patch);
    setPendingFocus(neighbor ? { kind: "row", id: neighbor.id } : null);
  };

  return (
    <div
      className="flex flex-col gap-2"
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && rootRef.current?.contains(next)) return;
        setKeyboardFocus("outside");
      }}
      onFocusCapture={(event) => {
        setKeyboardFocus(
          meetingTypeKeyboardFocus(rootRef.current, event.target),
        );
      }}
      ref={rootRef}
    >
      <div
        aria-hidden="true"
        className="grid grid-cols-[minmax(0,1fr)_8rem_4.5rem] gap-2 px-1"
      >
        <span className="text-sm text-text" id={NAME_CAPTION_ID}>
          Meeting type
        </span>
        <span className="text-sm text-text" id={DURATION_CAPTION_ID}>
          Duration
        </span>
        <span />
      </div>
      <ul aria-label="Meeting types" className="flex flex-col gap-1">
        {types.map((type, index) => {
          const position = index + 1;
          const saved =
            savedPage?.bookingUrl &&
            formMeetingTypes(savedPage).some((item) => item.id === type.id);
          const typeUrl =
            saved && savedPage?.bookingUrl
              ? new URL(savedPage.bookingUrl)
              : null;
          typeUrl?.searchParams.set("type", type.id);
          return (
            <li
              aria-label={type.label.trim() || `Meeting type ${position}`}
              className="c-focus-ring grid grid-cols-[minmax(0,1fr)_8rem_4.5rem] items-center gap-2 rounded p-1"
              key={type.id}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (isEnterKey(event)) {
                  event.preventDefault();
                  event.stopPropagation();
                  setPendingFocus({ kind: "label", id: type.id });
                  return;
                }
                if (!isRowDeleteKey(event) || !canRemove) return;
                event.preventDefault();
                event.stopPropagation();
                remove(index);
              }}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: the row takes focus so Delete can remove it without stealing Delete from the name input.
              tabIndex={0}
              {...{ [MEETING_TYPE_ROW_ATTR]: type.id }}
            >
              <input
                aria-invalid={invalid && type.label.trim() === ""}
                aria-labelledby={index === 0 ? NAME_CAPTION_ID : undefined}
                aria-label={
                  index === 0 ? undefined : `Meeting type ${position} name`
                }
                className={`${BOOKING_TEXT_INPUT_CLASS_NAME} w-full min-w-0`}
                id={labelInputId(type.id)}
                maxLength={BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH}
                onChange={(event) =>
                  onChange(setMeetingTypeLabel(form, index, event.target.value))
                }
                onKeyDown={(event) => {
                  if (isEscapeKey(event)) {
                    event.preventDefault();
                    event.stopPropagation();
                    setPendingFocus({ kind: "row", id: type.id });
                    return;
                  }
                  if (!isEnterKey(event)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setPendingFocus({ kind: "row", id: type.id });
                }}
                type="text"
                value={type.label}
                {...(index === errorAnchorIndex
                  ? bookingFieldAttrs("duration")
                  : {})}
              />
              <select
                aria-labelledby={index === 0 ? DURATION_CAPTION_ID : undefined}
                aria-label={
                  index === 0 ? undefined : `Meeting type ${position} duration`
                }
                className={BOOKING_SELECT_CLASS_NAME}
                id={index === 0 ? "booking-duration" : undefined}
                onChange={(event) =>
                  onChange(
                    setMeetingTypeDuration(
                      form,
                      index,
                      Number(event.target.value) as BookingDurationMinutes,
                    ),
                  )
                }
                value={type.durationMinutes}
                {...(index === 0 && errorAnchorIndex === -1
                  ? bookingFieldAttrs("duration")
                  : {})}
              >
                {BOOKING_DURATION_OPTIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
              <button
                aria-keyshortcuts="Delete"
                aria-label={`Remove ${type.label.trim() || `meeting type ${position}`}`}
                className={`c-focus-ring inline-flex h-8 items-center justify-center rounded text-text-muted hover:text-text ${canRemove ? "" : "invisible"}`}
                disabled={!canRemove}
                onClick={() => remove(index)}
                tabIndex={canRemove ? 0 : -1}
                title="Remove"
                type="button"
              >
                <ShortcutKeys keys="Delete" />
                <span className="pointer-coarse:inline hidden text-sm">
                  Remove
                </span>
              </button>
              <label className="col-span-full flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
                <span>Minimum notice</span>
                <select
                  className={BOOKING_SELECT_CLASS_NAME}
                  aria-label={`Minimum notice for ${type.label.trim() || `meeting type ${position}`}`}
                  value={type.minNoticeHours ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChange(
                      meetingTypesPatch(
                        types.map((item) => {
                          if (item.id !== type.id) return item;
                          const { minNoticeHours: _previous, ...base } = item;
                          return value === ""
                            ? base
                            : { ...base, minNoticeHours: Number(value) };
                        }),
                      ),
                    );
                  }}
                >
                  <option value="">Use page setting</option>
                  {[
                    ...new Set([
                      ...NOTICE_PRESETS,
                      ...(type.minNoticeHours === undefined
                        ? []
                        : [type.minNoticeHours]),
                    ]),
                  ]
                    .sort((a, b) => a - b)
                    .map((hours) => (
                      <option key={hours} value={hours}>
                        {hours === 0
                          ? "No minimum notice"
                          : hours === 1
                            ? "1 hour"
                            : `${hours} hours`}
                      </option>
                    ))}
                </select>
              </label>
              {typeUrl ? (
                <button
                  aria-label={`Copy link for ${type.label.trim() || `meeting type ${position}`}`}
                  className="c-focus-ring col-start-1 justify-self-start rounded text-sm text-text-muted underline hover:text-text"
                  onClick={() => {
                    void copyText(typeUrl.href).then((didCopy) =>
                      reportBookingLinkCopied(didCopy, "button", {
                        onCopy: "Meeting link copied",
                        onFail: "Could not copy the meeting link.",
                      }),
                    );
                  }}
                  type="button"
                >
                  Copy link
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between gap-2">
        <OverlayPanelActionButton
          aria-hidden={canAdd ? undefined : true}
          aria-keyshortcuts="T"
          className={canAdd ? "" : "invisible"}
          disabled={!canAdd}
          onClick={add}
          shortcut="T"
          tabIndex={canAdd ? 0 : -1}
          variant="ghost"
          {...settingsShortcutAttrs("add-meeting-type")}
        >
          Add type
        </OverlayPanelActionButton>
        <p
          aria-label={MEETING_TYPE_KEYBOARD_HINT_LABEL}
          className="flex pointer-coarse:hidden items-center gap-1 text-text-muted text-xs"
          role="status"
        >
          <span className="sr-only">
            {meetingTypeKeyboardHintText(keyboardFocus)}
          </span>
          {keyboardFocus === "name" ? (
            <>
              <ShortcutKeys keys="Enter" />
              <span aria-hidden>or</span>
              <ShortcutKeys keys="Escape" />
              <span aria-hidden>returns to row</span>
            </>
          ) : (
            <>
              {keyboardFocus !== "row" && <span aria-hidden>On row:</span>}
              <ShortcutKeys keys="Enter" />
              <span aria-hidden>edits name</span>
              <ShortcutKeys className="ml-1" keys="Delete" />
              <span aria-hidden>removes type</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
