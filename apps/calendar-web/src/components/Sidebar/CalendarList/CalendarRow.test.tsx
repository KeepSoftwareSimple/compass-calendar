import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as trackModule from "@web/auth/posthog/track";
import {
  initialPointerHintState,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { writeShortcutUsageProfile } from "@web/shortcuts/tips/shortcut-personalization.storage";
import { resetPointerIntentSessionForTests } from "@web/views/Week/pointer-intent/pointer-intent.session";
import { CalendarRow, calendarRowDisplayName } from "./CalendarRow";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const track = mock();
mockModuleForFile("@web/auth/posthog/track", trackModule, { track });

describe("calendarRowDisplayName", () => {
  it("keeps Microsoft's default Calendar title under the account heading", () => {
    const calendar = createMockCalendar({
      name: "Calendar",
      isPrimary: true,
      accountEmail: "user@outlook.com",
      provider: "microsoft",
    });
    expect(calendarRowDisplayName(calendar)).toBe("Calendar");
  });

  it("relabels a primary calendar whose name matches the account email", () => {
    const calendar = createMockCalendar({
      name: "ahab@pequod.com",
      isPrimary: true,
      accountEmail: "ahab@pequod.com",
    });
    expect(calendarRowDisplayName(calendar)).toBe("primary");
  });
});

describe("CalendarRow pointer teach", () => {
  beforeEach(() => {
    track.mockClear();
    resetPointerIntentSessionForTests();
    writeShortcutUsageProfile({ version: 2, actions: {}, shortcuts: {} });
    usePointerHintStore.setState(initialPointerHintState, true);
  });

  afterEach(() => {
    resetPointerIntentSessionForTests();
    usePointerHintStore.setState(initialPointerHintState, true);
  });

  it("pulses focus-calendar-digit when toggled with the pointer", () => {
    const calendar = createMockCalendar({ name: "Work" });
    const onToggle = mock();

    render(
      <ul>
        <CalendarRow calendar={calendar} onToggle={onToggle} pickKey="1" />
      </ul>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /hide work calendar/i }),
      { detail: 1 },
    );

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(
      "pointer_hint_shown",
      expect.objectContaining({ shortcut_id: "focus-calendar-digit" }),
    );
    expect(usePointerHintStore.getState().latestAttempt?.message).toContain(
      "Next time: hold",
    );
  });

  it("shows only this calendar from the Only button and teaches Shift+digit", () => {
    const calendar = createMockCalendar({ name: "Work" });
    const onToggle = mock();
    const onToggleOnly = mock();

    render(
      <ul>
        <CalendarRow
          calendar={calendar}
          onToggle={onToggle}
          onToggleOnly={onToggleOnly}
          pickKey="2"
        />
      </ul>,
    );

    const only = screen.getByRole("button", {
      name: /show only work calendar/i,
    });
    expect(only).toHaveAttribute("aria-keyshortcuts", "Shift+2");
    fireEvent.click(only, { detail: 1 });

    expect(onToggleOnly).toHaveBeenCalledWith(calendar, "Work");
    expect(onToggle).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith(
      "pointer_hint_shown",
      expect.objectContaining({ shortcut_id: "focus-calendar-only" }),
    );
  });

  it("names the row's own digit in the Only tooltip while the section is unfocused", async () => {
    const user = userEvent.setup();
    render(
      <ul>
        <CalendarRow
          calendar={createMockCalendar({ name: "Work" })}
          onToggle={mock()}
          onToggleOnly={mock()}
          rowKey="3"
        />
      </ul>,
    );

    await user.hover(
      screen.getByRole("button", { name: /show only work calendar/i }),
    );
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("3");
    expect(tooltip).not.toHaveTextContent("1-9");
  });

  it("offers Show all on the row that is showing alone", () => {
    const calendar = createMockCalendar({ name: "Work" });

    render(
      <ul>
        <CalendarRow
          calendar={calendar}
          isOnly
          onToggle={mock()}
          onToggleOnly={mock()}
        />
      </ul>,
    );

    expect(
      screen.getByRole("button", { name: "Show all calendars" }),
    ).toHaveTextContent("All");
  });

  it("has no Only button without a handler", () => {
    render(
      <ul>
        <CalendarRow
          calendar={createMockCalendar({ name: "Work" })}
          onToggle={mock()}
        />
      </ul>,
    );

    expect(
      screen.queryByRole("button", { name: /show only/i }),
    ).not.toBeInTheDocument();
  });
});
