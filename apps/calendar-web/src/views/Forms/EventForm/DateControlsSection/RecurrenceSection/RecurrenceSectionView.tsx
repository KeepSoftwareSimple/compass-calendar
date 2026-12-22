import { type Dispatch, type SetStateAction, useMemo, useState } from "react";
import dayjs from "@core/util/date/dayjs";
import { type GridEventDraft } from "@web/events/event-draft.types";
import { scheduleDatesFromDraft } from "@web/events/grid-event-draft.adapter";
import { RecurrenceEnds } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/components/RecurrenceEnds";
import { RecurrenceIntervalSelect } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/components/RecurrenceIntervalSelect";
import { RepeatMenu } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/components/RepeatMenu";
import { WeekDays } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/components/WeekDays";
import {
  buildRecurrencePresets,
  matchRecurrencePreset,
} from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/recurrence.presets";
import { recurrenceMinDateFromStart } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/recurrence-min-date";
import { useRecurrence } from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/useRecurrence/useRecurrence";

export interface RecurrenceSectionProps {
  draft: GridEventDraft;
  setDraft: Dispatch<SetStateAction<GridEventDraft | null>>;
  seriesRules?: readonly string[];
}

const NO_REPEAT = "none";
const CUSTOM = "custom";

// No auth/backend gate: anonymous (IndexedDB) mode stores the series record
// and expands occurrences at read time, and the signed-in backend-unavailable
// path falls back to that same local repository - recurrence works everywhere.
export function RecurrenceSection({
  draft,
  setDraft,
  seriesRules,
}: RecurrenceSectionProps) {
  const recurrenceHook = useRecurrence(draft, { setDraft }, seriesRules);
  const { setInterval, setFreq, setWeekDays, setUntil } = recurrenceHook;
  const { weekDays, interval, freq, until, count, pattern } = recurrenceHook;
  const { hasRecurrence, applyPattern, clearRecurrence, setEndsNever } =
    recurrenceHook;
  const recurrenceMinDate = recurrenceMinDateFromStart(
    draft.values.schedule.start,
  );

  const { startDate } = scheduleDatesFromDraft(draft);
  const start = useMemo(() => dayjs(startDate), [startDate]);
  const presets = useMemo(() => buildRecurrencePresets(start), [start]);
  const matchedPreset = hasRecurrence
    ? matchRecurrencePreset(pattern, presets)
    : null;

  // Custom stays open once picked, even if its settings happen to match a
  // preset, so the controls don't vanish while someone is using them.
  const [customOpen, setCustomOpen] = useState(false);
  const showCustom = hasRecurrence && (customOpen || !matchedPreset);

  const selectedId = !hasRecurrence
    ? NO_REPEAT
    : showCustom
      ? CUSTOM
      : (matchedPreset?.id ?? CUSTOM);

  const options = useMemo(
    () => [
      { id: NO_REPEAT, label: "Does not repeat" },
      ...presets.map(({ id, label }) => ({ id, label })),
      { id: CUSTOM, label: "Custom…" },
    ],
    [presets],
  );

  const label = !hasRecurrence
    ? "Repeat"
    : showCustom
      ? "Custom"
      : (matchedPreset?.label ?? "Custom");

  const onSelect = (id: string) => {
    if (id === NO_REPEAT) {
      setCustomOpen(false);
      clearRecurrence();
      return;
    }

    if (id === CUSTOM) {
      setCustomOpen(true);
      // Custom starts from weekly on the event's day, like Google.
      const weekly = presets.find((preset) => preset.id === "weekly");
      if (!hasRecurrence && weekly) applyPattern(weekly.pattern);
      return;
    }

    const preset = presets.find((candidate) => candidate.id === id);
    if (!preset) return;
    setCustomOpen(false);
    applyPattern(preset.pattern);
  };

  const defaultUntil = useMemo(
    () => start.add(3, "month").endOf("day").toDate(),
    [start],
  );

  return (
    <div className="flex w-full basis-full flex-col items-center gap-2 p-0">
      <RepeatMenu
        hasRecurrence={hasRecurrence}
        label={label}
        options={options}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      {showCustom && (
        <>
          <RecurrenceIntervalSelect
            initialValue={interval}
            frequency={freq}
            onChange={setInterval}
            onFreqSelect={setFreq}
            min={1}
            max={12}
          />

          <WeekDays value={weekDays} onChange={setWeekDays} />
        </>
      )}

      {hasRecurrence && (
        <RecurrenceEnds
          until={until}
          count={count}
          minDate={recurrenceMinDate}
          defaultUntil={defaultUntil}
          setUntil={setUntil}
          setEndsNever={setEndsNever}
        />
      )}
    </div>
  );
}
