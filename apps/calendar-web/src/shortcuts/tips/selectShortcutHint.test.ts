import { selectShortcutHint } from "@web/shortcuts/tips/selectShortcutHint";
import {
  getHintPlainText,
  type RankedShortcutHint,
} from "@web/shortcuts/tips/shortcut-tips.data";
import { describe, expect, it } from "bun:test";

const hintFor = (
  ...args: Parameters<typeof selectShortcutHint>
): RankedShortcutHint => selectShortcutHint(...args)!;

const calendarIdle = {
  isFormOpen: false,
  isLifeView: false,
  eventFocused: false,
  firstEventDone: false,
};

const afterFirstEvent = {
  ...calendarIdle,
  firstEventDone: true,
};

describe("selectShortcutHint", () => {
  it("teaches Shift+Down for a focused all-day event until it is used", () => {
    const ctx = {
      ...afterFirstEvent,
      eventFocused: true,
      allDayEventFocused: true,
    };
    const hint = hintFor(ctx);
    expect(hint.id).toBe("all-day-to-grid");
    expect(getHintPlainText(hint)).toContain("Shift+");
    expect(hintFor(ctx, ["all-day-to-grid"]).id).not.toBe("all-day-to-grid");
  });

  it("returns null when sidebar tips are muted", () => {
    expect(
      selectShortcutHint(calendarIdle, [], undefined, Date.now(), true),
    ).toBe(null);
  });

  it("teaches title then Enter while the first-event form is open", () => {
    expect(
      hintFor({
        ...calendarIdle,
        isFormOpen: true,
      }).id,
    ).toBe("first-event-save");
  });

  it("teaches save and Mod jump once the first event is done and the form is open", () => {
    expect(
      hintFor({
        ...calendarIdle,
        isFormOpen: true,
        firstEventDone: true,
      }).id,
    ).toBe("save-draft");
  });

  it("teaches T on Life even before the first real event", () => {
    expect(
      hintFor({
        ...calendarIdle,
        isLifeView: true,
        lifeThisWeekEligible: true,
      }).id,
    ).toBe("life-this-week");
  });

  it("never ranks calendar grid idle tips on Life", () => {
    const lifeCtx = {
      ...afterFirstEvent,
      isLifeView: true,
      lifeThisWeekEligible: false,
    };
    expect(hintFor(lifeCtx).id).toBe("command-palette");
    expect(hintFor({ ...lifeCtx, lifeThisWeekEligible: true }).id).not.toBe(
      "page-jump",
    );
    expect(hintFor(lifeCtx).id).not.toBe("event-jump");
  });

  it("prefers Life tips over a hidden event form on web Life", () => {
    expect(
      hintFor({
        ...calendarIdle,
        isLifeView: true,
        isFormOpen: true,
        isEventFormVisibleInSidebar: false,
        firstEventDone: true,
        lifeThisWeekEligible: true,
      }).id,
    ).toBe("life-this-week");
  });

  it("hides the Life T tip when this week cannot be shown", () => {
    expect(
      hintFor({
        ...calendarIdle,
        isLifeView: true,
        lifeThisWeekEligible: false,
      }).id,
    ).toBe("command-palette");
  });

  it("prefers a focused event over the first-event create prompt", () => {
    expect(
      hintFor({
        ...calendarIdle,
        eventFocused: true,
      }).id,
    ).toBe("edit-sequence");
  });

  it("asks for C until the first real event exists", () => {
    expect(hintFor(calendarIdle).id).toBe("create-event");
  });

  it("teaches hold-Mod on an idle calendar after the first event", () => {
    expect(hintFor(afterFirstEvent).id).toBe("page-jump");
  });

  it("keeps form hints ahead of Life, focus, and first-event create", () => {
    expect(
      hintFor({
        isFormOpen: true,
        isLifeView: true,
        eventFocused: true,
        firstEventDone: true,
      }).id,
    ).toBe("save-draft");
  });

  it("skips hold-Mod on an idle calendar once the user has demonstrated it", () => {
    expect(hintFor(afterFirstEvent, ["page-jump"]).id).toBe("event-jump");
  });

  it("teaches week-column letters after event jump on week view", () => {
    expect(
      hintFor(
        {
          ...afterFirstEvent,
          isWeekView: true,
          jumpableDayPrefixes: ["m", "w"],
        },
        ["page-jump", "event-jump"],
      ).id,
    ).toBe("week-day-focus");
  });

  it("names the first jumpable column at or after tomorrow", () => {
    const hint = hintFor(
      {
        ...afterFirstEvent,
        isWeekView: true,
        jumpableDayPrefixes: ["m", "w", "sa"],
        // Monday, so Wednesday is the next taught column, not Monday again.
        todayWeekday: 1,
      },
      ["page-jump", "event-jump"],
    );
    expect(getHintPlainText(hint)).toBe("Shift+W jumps to Wednesday");
  });

  it("wraps past the end of the week when nothing later is jumpable", () => {
    const hint = hintFor(
      {
        ...afterFirstEvent,
        isWeekView: true,
        jumpableDayPrefixes: ["m"],
        todayWeekday: 5,
      },
      ["page-jump", "event-jump"],
    );
    expect(getHintPlainText(hint)).toBe("Shift+M jumps to Monday");
  });

  it("teaches the column even while an event is focused, since Shift always works", () => {
    expect(
      hintFor(
        {
          ...afterFirstEvent,
          eventFocused: true,
          isWeekView: true,
          jumpableDayPrefixes: ["m"],
        },
        [
          "edit-sequence",
          "nudge",
          "nudge-hour",
          "edge-focus",
          "page-jump",
          "event-jump",
        ],
      ).id,
    ).toBe("week-day-focus");
  });

  it("skips the column tip when no day has a jump key", () => {
    expect(
      hintFor(
        { ...afterFirstEvent, isWeekView: true, jumpableDayPrefixes: [] },
        ["page-jump", "event-jump"],
      ).id,
    ).toBe("command-palette");
  });

  it("teaches the month's own moves first, one at a time", () => {
    const month = { ...afterFirstEvent, isMonthView: true };
    expect(hintFor(month, []).id).toBe("month-open-day");
    expect(hintFor(month, ["month-open-day"]).id).toBe("month-type-time");
    expect(hintFor(month, ["month-open-day", "month-type-time"]).id).toBe(
      "month-create-all-day",
    );
  });

  it("teaches month navigation on month view instead of week scroll tips", () => {
    expect(
      hintFor({ ...afterFirstEvent, isMonthView: true }, [
        "month-open-day",
        "month-type-time",
        "month-create-all-day",
        "page-jump",
        "command-palette",
        "create-event",
      ]).id,
    ).toBe("month-nav");
  });

  it("walks the idle pool in showcase order as primitives are demonstrated", () => {
    expect(hintFor(afterFirstEvent, ["page-jump", "event-jump"]).id).toBe(
      "command-palette",
    );
    expect(
      hintFor(afterFirstEvent, ["page-jump", "event-jump", "command-palette"])
        .id,
    ).toBe("create-event");
    expect(
      hintFor(afterFirstEvent, [
        "page-jump",
        "event-jump",
        "command-palette",
        "create-event",
      ]).id,
    ).toBe("grid-scroll");
  });

  it("rotates the idle pool after every primitive has been demonstrated", () => {
    const fullCycle = [
      "page-jump",
      "event-jump",
      "command-palette",
      "create-event",
      "grid-scroll",
      "week-nav",
    ] as const;
    expect(hintFor(afterFirstEvent, fullCycle.slice(1)).id).toBe("page-jump");
    expect(hintFor(afterFirstEvent, fullCycle).id).toBe("page-jump");
  });

  it("teaches nudge after the edit sequence once an event is focused", () => {
    expect(
      hintFor({ ...afterFirstEvent, eventFocused: true }, ["edit-sequence"]).id,
    ).toBe("nudge");
  });

  it("teaches the hour jump right after nudge once an event is focused", () => {
    const hint = hintFor({ ...afterFirstEvent, eventFocused: true }, [
      "edit-sequence",
      "nudge",
    ]);
    expect(hint.id).toBe("nudge-hour");
    expect(getHintPlainText(hint)).toContain("moves an hour");
  });

  it("teaches edge focus after the hour jump once an event is focused", () => {
    expect(
      hintFor({ ...afterFirstEvent, eventFocused: true }, [
        "edit-sequence",
        "nudge",
        "nudge-hour",
      ]).id,
    ).toBe("edge-focus");
  });

  it("teaches the action toolbar after save-draft is demonstrated", () => {
    expect(
      hintFor({ ...afterFirstEvent, isFormOpen: true }, ["save-draft"]).id,
    ).toBe("form-actions");
  });

  it("yields to the form footer while keyboard focus is inside the form", () => {
    expect(
      selectShortcutHint({
        ...afterFirstEvent,
        isFormOpen: true,
        formFocusInside: true,
      }),
    ).toBeNull();
  });

  it("falls through to the command palette once the form tips are demonstrated", () => {
    expect(
      hintFor({ ...afterFirstEvent, isFormOpen: true }, [
        "save-draft",
        "form-actions",
      ]).id,
    ).toBe("command-palette");
  });

  it("teaches week event scrolling after Life T is demonstrated", () => {
    expect(
      hintFor(
        { ...calendarIdle, isLifeView: true, lifeThisWeekEligible: true },
        ["life-this-week"],
      ).id,
    ).toBe("life-events-scroll");
  });

  it("falls through to the command palette after Life shortcuts are demonstrated", () => {
    expect(
      hintFor(
        { ...calendarIdle, isLifeView: true, lifeThisWeekEligible: true },
        ["life-this-week", "life-events-scroll"],
      ).id,
    ).toBe("command-palette");
  });

  it("keeps the first-event save funnel sticky even after Enter is demonstrated", () => {
    expect(
      hintFor({ ...calendarIdle, isFormOpen: true }, ["first-event-save"]).id,
    ).toBe("first-event-save");
  });
});
