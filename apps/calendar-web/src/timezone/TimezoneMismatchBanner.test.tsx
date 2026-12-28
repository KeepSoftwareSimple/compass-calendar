import { render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFocusNoticeShortcut } from "@web/shortcuts/notice-focus/useFocusNoticeShortcut";
import {
  TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY,
  TIMEZONE_MISMATCH_SWITCH_SHORTCUT_KEY,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { TimezoneMismatchBanner } from "@web/timezone/TimezoneMismatchBanner";
import { describe, expect, it } from "bun:test";
import "@testing-library/jest-dom";

describe("TimezoneMismatchBanner", () => {
  it("shows shortcut keycaps on both actions", () => {
    render(
      <TimezoneMismatchBanner
        browserZone="America/Denver"
        calendarZone="America/New_York"
        onKeep={() => {}}
        onSwitch={() => {}}
      />,
    );

    expect(
      screen.getByText(TIMEZONE_MISMATCH_SWITCH_SHORTCUT_KEY),
    ).toBeVisible();
    expect(screen.getByText(TIMEZONE_MISMATCH_KEEP_SHORTCUT_KEY)).toBeVisible();
  });

  it("fires switch from the H shortcut", async () => {
    const user = userEvent.setup();
    let switched = false;
    render(
      <TimezoneMismatchBanner
        browserZone="America/Denver"
        calendarZone="America/New_York"
        onKeep={() => {}}
        onSwitch={() => {
          switched = true;
        }}
      />,
    );

    await user.keyboard(`{${TIMEZONE_MISMATCH_SWITCH_SHORTCUT_KEY}}`);
    expect(switched).toBe(true);
  });

  it("keeps the calendar zone on a real p press, even with focus-notice bound", async () => {
    const user = userEvent.setup();
    renderHook(() => useFocusNoticeShortcut());
    let kept = false;
    let switched = false;
    render(
      <TimezoneMismatchBanner
        browserZone="America/Chicago"
        calendarZone="America/Denver"
        onKeep={() => {
          kept = true;
        }}
        onSwitch={() => {
          switched = true;
        }}
      />,
    );

    await user.keyboard("p");
    expect(kept).toBe(true);
    expect(switched).toBe(false);
    expect(screen.getByRole("button", { name: /Switch/ })).not.toHaveFocus();
  });

  it("switches on a real h press, even with focus-notice bound", async () => {
    const user = userEvent.setup();
    renderHook(() => useFocusNoticeShortcut());
    let kept = false;
    let switched = false;
    render(
      <TimezoneMismatchBanner
        browserZone="America/Chicago"
        calendarZone="America/Denver"
        onKeep={() => {
          kept = true;
        }}
        onSwitch={() => {
          switched = true;
        }}
      />,
    );

    await user.keyboard("h");
    expect(switched).toBe(true);
    expect(kept).toBe(false);
  });
});
