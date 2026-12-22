import { Frequency } from "rrule";
import { type Dayjs } from "@core/util/date/dayjs";
import {
  type FrequencyValues,
  WEEKDAY_RRULE_MAP,
  WEEKDAYS,
} from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/constants/recurrence.constants";

type WeekdayKey = (typeof WEEKDAYS)[number];

/** The editable shape of a repeat rule, as useRecurrence holds it. */
export interface RecurrencePattern {
  freq: FrequencyValues;
  interval: number;
  weekDays: WeekdayKey[];
  /** nth weekdays as rrule's [weekday, n] pairs, e.g. [[2, 3]] = third WE. */
  nthWeekdays: Array<[number, number]>;
}

export type RecurrencePresetId =
  | "daily"
  | "weekly"
  | "monthly"
  | "annually"
  | "weekdays";

export interface RecurrencePreset {
  id: RecurrencePresetId;
  label: string;
  pattern: RecurrencePattern;
}

const WORK_WEEK: WeekdayKey[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

const ORDINALS: Record<number, string> = {
  1: "first",
  2: "second",
  3: "third",
  4: "fourth",
  [-1]: "last",
};

const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

// A fifth weekday doesn't exist every month, so call it the last one, the
// way Google does ("Monthly on the last Friday").
const nthOfMonth = (start: Dayjs): number => {
  const nth = Math.ceil(start.date() / 7);
  return nth > 4 ? -1 : nth;
};

/** Presets for an event starting on `start`, in menu order. */
export const buildRecurrencePresets = (start: Dayjs): RecurrencePreset[] => {
  const dayKey = WEEKDAYS[start.day()];
  const dayName = capitalize(dayKey);
  const nth = nthOfMonth(start);

  return [
    {
      id: "daily",
      label: "Daily",
      pattern: {
        freq: Frequency.DAILY,
        interval: 1,
        weekDays: [],
        nthWeekdays: [],
      },
    },
    {
      id: "weekly",
      label: `Weekly on ${dayName}`,
      pattern: {
        freq: Frequency.WEEKLY,
        interval: 1,
        weekDays: [dayKey],
        nthWeekdays: [],
      },
    },
    {
      id: "monthly",
      label: `Monthly on the ${ORDINALS[nth]} ${dayName}`,
      pattern: {
        freq: Frequency.MONTHLY,
        interval: 1,
        weekDays: [],
        nthWeekdays: [[WEEKDAY_RRULE_MAP[dayKey].weekday, nth]],
      },
    },
    {
      id: "annually",
      label: `Annually on ${start.format("MMMM D")}`,
      pattern: {
        freq: Frequency.YEARLY,
        interval: 1,
        weekDays: [],
        nthWeekdays: [],
      },
    },
    {
      id: "weekdays",
      label: "Every weekday (Monday to Friday)",
      pattern: {
        freq: Frequency.WEEKLY,
        interval: 1,
        weekDays: WORK_WEEK,
        nthWeekdays: [],
      },
    },
  ];
};

const weekDaysKey = (days: readonly WeekdayKey[]) =>
  [...days].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b)).join(",");

const nthKey = (pairs: ReadonlyArray<readonly [number, number]>) =>
  pairs
    .map(([weekday, n]) => `${n}:${weekday}`)
    .sort()
    .join(",");

export const patternsEqual = (a: RecurrencePattern, b: RecurrencePattern) =>
  a.freq === b.freq &&
  a.interval === b.interval &&
  weekDaysKey(a.weekDays) === weekDaysKey(b.weekDays) &&
  nthKey(a.nthWeekdays) === nthKey(b.nthWeekdays);

/** The preset a pattern matches, or null when only Custom describes it. */
export const matchRecurrencePreset = (
  pattern: RecurrencePattern,
  presets: readonly RecurrencePreset[],
): RecurrencePreset | null =>
  presets.find((preset) => patternsEqual(preset.pattern, pattern)) ?? null;
