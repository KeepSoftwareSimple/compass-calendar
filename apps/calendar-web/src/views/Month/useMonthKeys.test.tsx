import { HotkeyManager } from "@tanstack/react-hotkeys";
import { act, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import dayjs from "@core/util/date/dayjs";
import { clearAppLockReasons } from "@web/shortcuts/app-lock";
import { clearFloatingLayerReasons } from "@web/shortcuts/floating-layer";
import { DIGIT_AMBIGUOUS_COMMIT_MS } from "@web/shortcuts/shift-hint/assign-shift-hint-keys";
import { useMonthKeys } from "@web/views/Month/useMonthKeys";
import { beforeEach, describe, expect, it, mock } from "bun:test";

const noop = () => {};

const renderMonthKeys = () => {
  const onJumpDate = mock();
  const onJumpEvent = mock();
  const onCreateAt = mock();
  const hook = renderHook(() =>
    useMonthKeys({
      isFormOpen: false,
      isPickingRange: false,
      isAgendaOpen: false,
      selected: dayjs("2027-02-03"),
      maxDay: 28,
      agendaLength: 0,
      dayEventCount: 0,
      activeCalendarFocus: () => true,
      isAgendaTarget: () => false,
      onPage: noop,
      onStep: noop,
      onRowEdge: noop,
      onOpenDate: noop,
      onJumpDate,
      onJumpEvent,
      onGridEvent: noop,
      onStepEvent: noop,
      onCloseAgenda: noop,
      onCreateAt,
    }),
  );
  return { ...hook, onCreateAt, onJumpDate, onJumpEvent };
};

describe("useMonthKeys date jump", () => {
  beforeEach(() => {
    HotkeyManager.resetInstance();
    clearAppLockReasons();
    clearFloatingLayerReasons();
    document.body.innerHTML = "";
    (document.activeElement as HTMLElement | null)?.blur();
  });

  it("jumps to a two-digit day typed with focus on the page body", async () => {
    const { result, onJumpDate, onCreateAt } = renderMonthKeys();

    await userEvent.keyboard("f");
    expect(result.current.dayJump).toBe(true);

    await userEvent.keyboard("11");

    expect(onJumpDate).toHaveBeenCalledWith(11);
    expect(onCreateAt).not.toHaveBeenCalled();
    expect(result.current.dayJump).toBe(false);
  });

  it("commits a lone digit that can't start a longer day right away", async () => {
    const { onJumpDate } = renderMonthKeys();

    await userEvent.keyboard("f5");

    expect(onJumpDate).toHaveBeenCalledWith(5);
  });

  it("waits briefly on a digit that could start a longer day", async () => {
    const { onJumpDate } = renderMonthKeys();

    await userEvent.keyboard("f2");
    expect(onJumpDate).not.toHaveBeenCalled();

    await act(
      () =>
        new Promise((resolve) =>
          setTimeout(resolve, DIGIT_AMBIGUOUS_COMMIT_MS + 50),
        ),
    );
    expect(onJumpDate).toHaveBeenCalledWith(2);
  });

  it("leaves date jump on Esc, wherever focus is", async () => {
    const { result, onJumpDate } = renderMonthKeys();

    await userEvent.keyboard("f");
    await userEvent.keyboard("{Escape}");

    expect(result.current.dayJump).toBe(false);
    expect(result.current.announcement).toBe("Date jump off.");
    await userEvent.keyboard("1");
    expect(onJumpDate).not.toHaveBeenCalled();
  });

  it("toggles date jump off with a second f", async () => {
    const { result } = renderMonthKeys();

    await userEvent.keyboard("ff");

    expect(result.current.dayJump).toBe(false);
  });

  it("says so when the typed day isn't in the month", async () => {
    const { result, onJumpDate } = renderMonthKeys();

    await userEvent.keyboard("f29");

    expect(onJumpDate).not.toHaveBeenCalled();
    expect(result.current.announcement).toBe("That date isn’t in this month.");
  });
});
