import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseLifeDate } from "@core/life/life-math";
import dayjs, { type Dayjs } from "@core/util/date/dayjs";
import {
  type CaptionPickerView,
  DatePicker,
} from "@web/components/DatePicker/DatePicker";
import {
  clickDatePickerMonthNav,
  consumeDatePickerKey,
  focusKeyboardSelectedDay,
} from "@web/components/DatePicker/date-picker-keyboard-dom.util";
import {
  calendarAction,
  datePickerPageStep,
  isDatePickerCalendarKey,
  isDatePickerClosedFieldKey,
  movePickerCursor,
} from "@web/components/DatePicker/date-picker-keys.util";
import { useCaptionableGridDatePickerHint } from "@web/shortcuts/tips/useDatePickerSidebarHints";
import {
  consumeUiFocusTextInsertSuppress,
  shouldSuppressUiFocusTextInsert,
  stripTrailingLetter,
} from "@web/shortcuts/ui-focus/ui-focus-text-insert.util";
import {
  formatLifeBirthDatePreview,
  lifeBirthDateDraftPreview,
  lifeBirthDateGridAnchor,
  parseLifeBirthDateInput,
} from "@web/views/Life/parseLifeBirthDateInput.util";

const LIFE_BIRTH_INPUT_CLASSNAME =
  "c-life-input c-life-birth-date-field__input h-12 w-full max-w-44 rounded-lg border border-border";

/** `calendarClassName` for this field's popover; the only picker that uses it. */
const LIFE_BIRTH_PICKER_CLASSNAME = "lifeBirthDatePicker";

const calendarMonthCaptionSelector = `.${LIFE_BIRTH_PICKER_CLASSNAME} [aria-label*="choose month and year"]`;

const readOpenCalendarMonthLabel = (): string | null =>
  document.querySelector(calendarMonthCaptionSelector)?.textContent?.trim() ??
  null;

export interface LifeBirthDateFieldProps {
  id: string;
  isOpen: boolean;
  maxDate: Date;
  minDate: Date;
  onCalendarClose: () => void;
  onCalendarOpen: () => void;
  onCommit: (date: Date | null) => void;
  storedBirthDate: string;
  today: Date;
}

export function LifeBirthDateField({
  id,
  isOpen,
  maxDate,
  minDate,
  onCalendarClose,
  onCalendarOpen,
  onCommit,
  storedBirthDate,
  today,
}: LifeBirthDateFieldProps) {
  const todayDayjs = dayjs(today);
  const committedDate = parseLifeDate(storedBirthDate);
  const committedRef = useRef(committedDate);
  committedRef.current = committedDate;

  const containerRef = useRef<HTMLDivElement>(null);
  const calendarCloseRequestedRef = useRef(false);
  const requestCalendarClose = () => {
    if (calendarCloseRequestedRef.current) return;
    calendarCloseRequestedRef.current = true;
    onCalendarClose();
  };

  const [pickerMonth, setPickerMonth] = useState(() =>
    dayjs(committedDate ?? today).startOf("month"),
  );
  const pickerMonthRef = useRef(pickerMonth);
  const syncPickerMonth = (next: Dayjs) => {
    const month = next.startOf("month");
    pickerMonthRef.current = month;
    setPickerMonth(month);
  };

  const [pickerCursor, setPickerCursor] = useState<Dayjs | null>(null);
  const pickerCursorRef = useRef<Dayjs | null>(null);
  const [gridFocused, setGridFocusedState] = useState(false);
  const isGridFocusedRef = useRef(false);
  const setGridFocused = useCallback((next: boolean) => {
    isGridFocusedRef.current = next;
    setGridFocusedState(next);
  }, []);
  const setPickerCursorSync = (next: Dayjs | null) => {
    pickerCursorRef.current = next;
    setPickerCursor(next);
  };

  const [draftText, setDraftText] = useState<string>();
  const shownDateRef = useRef<number | null>(null);
  const draftParseKeyRef = useRef("");
  const [monthNudgeTick, setMonthNudgeTick] = useState(0);
  const [captionView, setCaptionView] = useState<CaptionPickerView>("day");

  const { onPickerInputFocus, onPickerInputBlur } =
    useCaptionableGridDatePickerHint({
      baseId: "date-picker-life",
      isOpen,
      captionView,
      inputPhrase: "birth date",
    });

  // biome-ignore lint/correctness/useExhaustiveDependencies: reopen picks month from input parse or committed date.
  useEffect(() => {
    if (!isOpen) {
      pickerCursorRef.current = null;
      setPickerCursor(null);
      setGridFocused(false);
      setCaptionView("day");
      return;
    }
    calendarCloseRequestedRef.current = false;
    const inputValue =
      containerRef.current?.querySelector("input")?.value.trim() ?? "";
    const anchor = lifeBirthDateGridAnchor(
      parseLifeBirthDateInput(inputValue, parseOptions),
    );
    if (anchor) {
      applyGridAnchor(anchor);
      return;
    }
    // Opening from the input already ran `applyGridAnchor` before `isOpen`
    // flipped. The first effect tick can still read an empty input while
    // react-datepicker catches up, which would incorrectly snap the month
    // to `today`. If the cursor is already set, keep that month.
    if (pickerCursorRef.current !== null) {
      return;
    }
    syncPickerMonth(dayjs(committedRef.current ?? today));
  }, [isOpen, today]);

  useEffect(() => {
    committedRef.current = parseLifeDate(storedBirthDate);
  }, [storedBirthDate]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: caption prev/next can change `pickerMonth` without a new `pickerCursor` reference; we still refocus the keyboard-selected cell.
  useEffect(() => {
    if (!isOpen || pickerCursor === null || !gridFocused) return;
    const id = window.requestAnimationFrame(() => {
      focusKeyboardSelectedDay(
        LIFE_BIRTH_PICKER_CLASSNAME,
        pickerCursor.toDate(),
        () => isGridFocusedRef.current,
      );
    });
    return () => window.cancelAnimationFrame(id);
  }, [isOpen, pickerCursor, gridFocused, pickerMonth]);

  useEffect(() => {
    if (isOpen) return;
    const input = containerRef.current?.querySelector("input");
    if (!input) return;
    const committed = parseLifeDate(storedBirthDate);
    const isDraft =
      input === document.activeElement &&
      committed &&
      shownDateRef.current === committed.getTime();
    if (isDraft) return;
    shownDateRef.current = committed?.getTime() ?? null;
    input.value = committed ? formatLifeBirthDatePreview(committed) : "";
    setDraftText(undefined);
  }, [isOpen, storedBirthDate]);

  const parseOptions = {
    today: todayDayjs,
    minDate,
    maxDate,
  };

  const draftParse = parseLifeBirthDateInput(draftText ?? "", parseOptions);

  const applyGridAnchor = (anchor: { month: Dayjs; cursor: Dayjs }) => {
    setPickerCursorSync(anchor.cursor);
    if (!anchor.month.isSame(pickerMonthRef.current, "month")) {
      syncPickerMonth(anchor.month);
      setMonthNudgeTick((tick) => tick + 1);
    }
  };

  const syncGridFromDraft = () => {
    const anchor = lifeBirthDateGridAnchor(draftParse);
    if (!anchor) return;
    applyGridAnchor(anchor);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: draftParse identity tracks typed parse results.
  useEffect(() => {
    const key =
      draftParse.kind === "date"
        ? `date:${draftParse.date.getTime()}`
        : draftParse.kind === "year"
          ? `year:${draftParse.year}`
          : "";
    if (key === draftParseKeyRef.current) return;
    draftParseKeyRef.current = key;
    if (!key) return;
    syncGridFromDraft();
  }, [draftParse]);

  useEffect(() => {
    if (!isOpen || monthNudgeTick === 0) return;

    const targetLabel = pickerMonthRef.current.format("MMM YYYY");
    let attempts = 0;
    let cancelled = false;

    const step = () => {
      if (cancelled || attempts++ > 24) return;
      const label = readOpenCalendarMonthLabel();
      if (label === targetLabel) return;

      const current = label ? dayjs(label, "MMM YYYY") : null;
      if (!current?.isValid()) return;

      const targetMonth = pickerMonthRef.current.startOf("month");
      const currentMonth = current.startOf("month");
      if (currentMonth.isSame(targetMonth, "month")) return;

      clickDatePickerMonthNav(
        LIFE_BIRTH_PICKER_CLASSNAME,
        currentMonth.isBefore(targetMonth) ? 1 : -1,
      );
      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
    return () => {
      cancelled = true;
    };
  }, [isOpen, monthNudgeTick]);

  const revertInput = (target: HTMLInputElement) => {
    const committed = committedRef.current;
    target.value = committed ? formatLifeBirthDatePreview(committed) : "";
    setDraftText(undefined);
    draftParseKeyRef.current = "";
  };

  const commitParsedDate = (date: Date) => {
    committedRef.current = date;
    shownDateRef.current = date.getTime();
    onCommit(date);
    setDraftText(undefined);
    draftParseKeyRef.current = "";
  };

  const openCalendarFromInput = (input: HTMLInputElement) => {
    setDraftText(input.value);
    const parsed = parseLifeBirthDateInput(input.value.trim(), parseOptions);
    const anchor = lifeBirthDateGridAnchor(parsed);
    if (anchor) {
      applyGridAnchor(anchor);
      setGridFocused(true);
    }
    onCalendarOpen();
    if (anchor)
      focusKeyboardSelectedDay(
        LIFE_BIRTH_PICKER_CLASSNAME,
        anchor.cursor.toDate(),
        () => isGridFocusedRef.current,
      );
  };

  const commitOrRevert = (
    target: HTMLInputElement,
  ): "committed" | "unchanged" | "rejected" | "year" => {
    const value = target.value.trim();
    if (!value && committedRef.current) {
      revertInput(target);
      return "unchanged";
    }
    if (shouldSuppressUiFocusTextInsert("i") && value.endsWith("i")) {
      stripTrailingLetter(target, "i");
    }
    setDraftText(target.value);
    const committed = committedRef.current;
    if (committed && value === formatLifeBirthDatePreview(committed)) {
      return "unchanged";
    }

    const parsed = parseLifeBirthDateInput(value, parseOptions);

    if (parsed.kind === "empty") {
      onCommit(null);
      setDraftText(undefined);
      draftParseKeyRef.current = "";
      return "committed";
    }
    if (parsed.kind === "year") {
      const anchor = lifeBirthDateGridAnchor(parsed);
      if (anchor) applyGridAnchor(anchor);
      return "year";
    }
    if (parsed.kind === "invalid") {
      revertInput(target);
      return "rejected";
    }
    if (
      committedRef.current &&
      parsed.date.getTime() === committedRef.current.getTime()
    ) {
      return "unchanged";
    }
    commitParsedDate(parsed.date);
    return "committed";
  };

  const pickFromOpenCalendar = (input: HTMLInputElement) => {
    const trimmed = input.value.trim();
    const parsed = trimmed
      ? parseLifeBirthDateInput(trimmed, parseOptions)
      : null;
    const picked =
      parsed?.kind === "date"
        ? dayjs(parsed.date)
        : (pickerCursorRef.current ??
          dayjs(committedRef.current ?? today).startOf("day"));
    commitParsedDate(picked.startOf("day").toDate());
    requestCalendarClose();
  };

  const stepCalendarMonth = (deltaMonths: number) => {
    clickDatePickerMonthNav(LIFE_BIRTH_PICKER_CLASSNAME, deltaMonths);
    syncPickerMonth(pickerMonthRef.current.add(deltaMonths, "month"));
  };

  const stepCalendarYear = (deltaYears: number) => {
    syncPickerMonth(pickerMonthRef.current.add(deltaYears, "year"));
  };

  const handleOpenCalendarKeys = (
    event: React.KeyboardEvent,
    target: EventTarget | null,
  ) => {
    const input = containerRef.current?.querySelector("input");
    const isInputTarget = target instanceof HTMLInputElement;
    const isDayTarget =
      target instanceof HTMLElement &&
      (target.classList.contains("react-datepicker__day") ||
        target.getAttribute("role") === "option");

    if (event.key === "Tab") {
      if (input instanceof HTMLInputElement) commitOrRevert(input);
      setGridFocused(false);
      requestCalendarClose();
      event.stopPropagation();
      return;
    }

    const pageStep = datePickerPageStep(event.key, event.shiftKey);
    if (pageStep) {
      consumeDatePickerKey(event);
      if (pageStep.unit === "year") stepCalendarYear(pageStep.delta);
      else stepCalendarMonth(pageStep.delta);
      return;
    }

    if (!isDatePickerCalendarKey(event.key)) return;

    if (
      isInputTarget &&
      !gridFocused &&
      (event.key === "ArrowLeft" || event.key === "ArrowRight")
    ) {
      return;
    }

    if (!isInputTarget && !isDayTarget && !gridFocused) return;

    consumeDatePickerKey(event);

    if (
      isInputTarget &&
      event.key === "ArrowDown" &&
      pickerCursorRef.current === null
    ) {
      const inputEl = target as HTMLInputElement;
      // `draftText`/`draftParse` lag one React commit behind `input.value`
      // (programmatic `fill`, fast typing). Parse the live value synchronously.
      setDraftText(inputEl.value);
      const parsed = parseLifeBirthDateInput(
        inputEl.value.trim(),
        parseOptions,
      );
      const anchor = lifeBirthDateGridAnchor(parsed);
      let cursorForFocus: Dayjs;
      if (anchor) {
        applyGridAnchor(anchor);
        cursorForFocus = anchor.cursor;
      } else {
        const fallback = dayjs(committedRef.current ?? today).startOf("day");
        setPickerCursorSync(fallback);
        cursorForFocus = fallback;
        if (!fallback.isSame(pickerMonthRef.current, "month")) {
          syncPickerMonth(fallback);
          setMonthNudgeTick((tick) => tick + 1);
        }
      }
      setGridFocused(true);
      focusKeyboardSelectedDay(
        LIFE_BIRTH_PICKER_CLASSNAME,
        cursorForFocus.toDate(),
        () => isGridFocusedRef.current,
      );
      return;
    }

    const action = calendarAction(event.key);
    switch (action.kind) {
      case "moveCursor": {
        const next = movePickerCursor(
          pickerCursorRef.current,
          committedRef.current ?? today,
          action.days,
        );
        setPickerCursorSync(next);
        if (!next.isSame(pickerMonthRef.current, "month")) {
          syncPickerMonth(next);
        }
        setGridFocused(true);
        focusKeyboardSelectedDay(
          LIFE_BIRTH_PICKER_CLASSNAME,
          next.toDate(),
          () => isGridFocusedRef.current,
        );
        break;
      }
      case "pickCursor":
        if (input instanceof HTMLInputElement) pickFromOpenCalendar(input);
        break;
      case "close":
        requestCalendarClose();
        setGridFocused(false);
        input?.focus();
        break;
    }
  };

  const handleKeyDownCapture = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (consumeUiFocusTextInsertSuppress(event.key)) {
      consumeDatePickerKey(event);
      return;
    }

    const target = event.target;

    if (isOpen) {
      handleOpenCalendarKeys(event, target);
      return;
    }

    if (!(target instanceof HTMLInputElement)) return;

    if (event.key === "Backspace") {
      event.stopPropagation();
      return;
    }

    if (!isDatePickerClosedFieldKey(event.key)) {
      if (event.key === "Escape") {
        revertInput(target);
        event.stopPropagation();
      } else if (event.key === "Tab") {
        commitOrRevert(target);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      consumeDatePickerKey(event);
      openCalendarFromInput(target);
      return;
    }

    if (event.key === "Enter") {
      consumeDatePickerKey(event);
      const outcome = commitOrRevert(target);
      if (outcome === "unchanged" || outcome === "year") {
        openCalendarFromInput(target);
      }
    }
  };

  const draftTrimmed = draftText?.trim() ?? "";
  const previewLine = lifeBirthDateDraftPreview(draftParse, draftTrimmed);

  const previewIsError = draftParse.kind === "invalid" && draftTrimmed !== "";

  return (
    <div
      ref={containerRef}
      className="c-life-birth-date-field flex w-full max-w-44 flex-col items-center gap-1"
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (
          next instanceof Element &&
          (containerRef.current?.contains(next) ||
            next.closest(".react-datepicker"))
        )
          return;
        if (isOpen) {
          setGridFocused(false);
          requestCalendarClose();
        }
        if (event.target instanceof HTMLInputElement) {
          commitOrRevert(event.target);
        }
      }}
      onKeyDownCapture={handleKeyDownCapture}
    >
      <p
        aria-live="polite"
        className={`order-last h-4 w-full shrink-0 truncate text-xs leading-4 ${
          previewIsError ? "text-danger" : "text-text-muted"
        }`}
        data-testid="life-birth-date-preview"
        title={previewLine || undefined}
      >
        {previewLine || "\u00a0"}
      </p>
      <div className="group/control relative w-full">
        <DatePicker
          aria-label="Date of birth"
          calendarClassName={LIFE_BIRTH_PICKER_CLASSNAME}
          captionPicker
          dateFormat="MMM d, yyyy"
          onCaptionViewChange={setCaptionView}
          onPickerInputFocus={onPickerInputFocus}
          onPickerInputBlur={onPickerInputBlur}
          id={id}
          inputClassName={LIFE_BIRTH_INPUT_CLASSNAME}
          isOpen={isOpen}
          maxDate={maxDate}
          minDate={minDate}
          onCalendarClose={requestCalendarClose}
          onCalendarKeyDownCapture={(event) => {
            if (!isOpen) return;
            handleOpenCalendarKeys(event, event.target);
          }}
          onCalendarOpen={onCalendarOpen}
          onChange={(date) => {
            if (!date) onCommit(null);
          }}
          onFocus={(event) => {
            if (event.target instanceof HTMLInputElement) {
              setGridFocused(false);
              if (!isOpen) event.target.select();
            }
          }}
          onInputClick={onCalendarOpen}
          onMonthChange={(date) => {
            syncPickerMonth(dayjs(date));
          }}
          onSelect={(date, event) => {
            if (!date || !isOpen) return;
            const target = event?.target;
            if (
              !(target instanceof HTMLElement) ||
              !target.classList.contains("react-datepicker__day")
            ) {
              return;
            }
            commitParsedDate(date);
          }}
          onChangeRaw={(event) => {
            if (event?.type === "click") return;
            const input = event?.currentTarget;
            if (!(input instanceof HTMLInputElement)) return;
            setGridFocused(false);
            setDraftText(input.value);
          }}
          openToDate={pickerMonth.toDate()}
          highlightDates={
            isOpen && pickerCursor
              ? [
                  {
                    "react-datepicker__day--keyboard-selected": [
                      pickerCursor.toDate(),
                    ],
                  },
                ]
              : undefined
          }
          placeholderText="Select date"
          preventOpenOnFocus
          selected={committedDate ?? undefined}
          value={isOpen ? draftText : undefined}
          title="Date of birth"
          view="grid"
          withTodayButton={false}
          withUnderline={false}
        />
      </div>
    </div>
  );
}
