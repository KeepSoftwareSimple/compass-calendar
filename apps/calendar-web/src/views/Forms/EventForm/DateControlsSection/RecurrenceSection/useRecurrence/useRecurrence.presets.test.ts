import { renderHook } from "@testing-library/react";
import { act, type Dispatch, type SetStateAction } from "react";
import { EventScheduleSchema } from "@core/types/event.contracts";
import dayjs from "@core/util/date/dayjs";
import { createMockEvent } from "@web/__tests__/utils/factories/event.factory";
import { type GridEventDraft } from "@web/events/event-draft.types";
import {
  createGridEventDraft,
  editGridEventDraft,
  resolveDraftRecurrenceRules,
} from "@web/events/grid-event-draft.adapter";
import {
  buildRecurrencePresets,
  matchRecurrencePreset,
} from "@web/views/Forms/EventForm/DateControlsSection/RecurrenceSection/recurrence.presets";
import { useRecurrence } from "./useRecurrence";
import { describe, expect, it } from "bun:test";

// Wednesday Jan 20, 2027: the third Wednesday of the month.
const START = new Date("2027-01-20T15:00:00.000Z");
const END = new Date("2027-01-20T16:00:00.000Z");

const mount = (initial: GridEventDraft) => {
  let draft = initial;
  const setDraft: Dispatch<SetStateAction<GridEventDraft | null>> = (
    updater,
  ) => {
    const next = typeof updater === "function" ? updater(draft) : updater;
    if (next) draft = next;
  };
  const hook = renderHook(() => useRecurrence(draft, { setDraft }));
  const settle = () => {
    // Re-render until the hook's draft-sync effect stops changing the draft.
    for (let i = 0; i < 3; i++) hook.rerender();
  };

  return {
    hook,
    settle,
    rules: () => resolveDraftRecurrenceRules(draft),
  };
};

const presetPattern = (id: string) => {
  const preset = buildRecurrencePresets(dayjs(START)).find((p) => p.id === id);
  if (!preset) throw new Error(`missing preset ${id}`);
  return preset.pattern;
};

const createDraft = () =>
  createGridEventDraft({
    kind: "timed",
    start: START,
    end: END,
    timeZone: "UTC",
  });

const editDraft = (rules: string[]) => {
  const source = createMockEvent({
    schedule: EventScheduleSchema.parse({
      kind: "timed",
      start: START.toISOString(),
      end: END.toISOString(),
      timeZone: "UTC",
    }),
    recurrence: { kind: "series", rules },
  });
  const draft = editGridEventDraft(source);
  if (!draft) throw new Error("expected edit draft");
  return draft;
};

describe("useRecurrence presets and Never", () => {
  it("turns repeating on from a preset, with no end", () => {
    const { hook, settle, rules } = mount(createDraft());

    act(() => hook.result.current.applyPattern(presetPattern("weekly")));
    settle();

    const dayKey = dayjs(START).format("dd").toUpperCase();
    expect(rules()).toHaveLength(1);
    expect(rules()[0]).toContain("FREQ=WEEKLY");
    expect(rules()[0]).toContain(`BYDAY=${dayKey}`);
    expect(rules()[0]).not.toContain("UNTIL");
    expect(hook.result.current.hasRecurrence).toBe(true);
    expect(hook.result.current.until).toBeNull();
  });

  it("keeps a monthly nth weekday through later edits to the end", () => {
    const { hook, settle, rules } = mount(createDraft());

    act(() => hook.result.current.applyPattern(presetPattern("monthly")));
    settle();
    const monthly = rules();
    expect(monthly[0]).toContain("FREQ=MONTHLY");
    expect(monthly[0]).toContain("BYDAY=3WE");

    act(() => hook.result.current.setUntil(new Date("2027-06-30T12:00:00Z")));
    settle();

    expect(rules()[0]).toContain("BYDAY=3WE");
    expect(rules()[0]).toContain("UNTIL=");

    const presets = buildRecurrencePresets(dayjs(START));
    expect(
      matchRecurrencePreset(hook.result.current.pattern, presets)?.id,
    ).toBe("monthly");
  });

  it("Never removes an existing end date", () => {
    const { hook, settle, rules } = mount(
      editDraft(["RRULE:FREQ=WEEKLY;BYDAY=WE;UNTIL=20270331T235959Z"]),
    );
    expect(hook.result.current.until).not.toBeNull();

    act(() => hook.result.current.setEndsNever());
    settle();

    expect(rules()[0]).toContain("BYDAY=WE");
    expect(rules()[0]).not.toContain("UNTIL");
    expect(hook.result.current.until).toBeNull();
  });

  it("Never removes an occurrence count from Google", () => {
    const { hook, settle, rules } = mount(
      editDraft(["RRULE:FREQ=DAILY;COUNT=10"]),
    );
    expect(hook.result.current.count).toBe(10);

    act(() => hook.result.current.setEndsNever());
    settle();

    expect(rules()[0]).toContain("FREQ=DAILY");
    expect(rules()[0]).not.toContain("COUNT");
    expect(hook.result.current.count).toBeNull();
  });

  it("opening a Google monthly nth rule leaves it as written", () => {
    const rule = "RRULE:FREQ=MONTHLY;BYDAY=3WE";
    const { settle, rules, hook } = mount(editDraft([rule]));
    settle();

    expect(rules()).toEqual([rule]);
    expect(hook.result.current.pattern.nthWeekdays).toEqual([[2, 3]]);
  });

  it("clearRecurrence turns repeating off", () => {
    const { hook, settle, rules } = mount(
      editDraft(["RRULE:FREQ=WEEKLY;BYDAY=WE"]),
    );

    act(() => hook.result.current.clearRecurrence());
    settle();

    expect(rules()).toEqual([]);
    expect(hook.result.current.hasRecurrence).toBe(false);
  });
});
