import { HotkeyManager, HotkeysProvider } from "@tanstack/react-hotkeys";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { act, type PropsWithChildren } from "react";
import { pressKey } from "@web/__tests__/utils/keyboard.test.util";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { createCompassQueryClient } from "@web/api/query-client";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import * as statusToastUtil from "@web/common/utils/toast/status-toast.util";
import {
  initialFirstEventPromptState,
  useFirstEventPromptStore,
} from "@web/components/FirstEventPrompt/first-event.store";
import {
  initialShortcutShowcaseState,
  useShortcutShowcaseStore,
} from "@web/components/ShortcutShowcase/showcase.store";
import {
  createGridEventDraft,
  timedGridSchedule,
} from "@web/events/grid-event-draft.adapter";
import { draftActions } from "@web/events/stores/draft.store";
import {
  readAllDayRowExpanded,
  resetAllDayRowCollapseStoreForTests,
  setAllDayRowCollapsible,
} from "@web/grid/all-day-row/allDayRowCollapse.store";
import {
  edgeFocusActions,
  initialEdgeFocusState,
  useEdgeFocusStore,
} from "@web/grid/shortcuts/edge-focus.store";
import { eventJumpActions } from "@web/shortcuts/shift-hint/event-jump.store";
import {
  getTimeTravelZone,
  resetTimeTravelStoreForTests,
  setTimeTravelZone,
} from "@web/timezone/time-travel.store";
import {
  selectTimezoneDialogOpen,
  selectTimezoneDialogPurpose,
  timezoneDialogActions,
  useTimezoneDialogStore,
} from "@web/timezone/timezone-dialog.store";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const showStatusToast = mock();
mockModuleForFile(
  "@web/common/utils/toast/status-toast.util",
  statusToastUtil,
  {
    showStatusToast,
  },
);

const { useCalendarViewShortcuts } =
  require("./useCalendarViewShortcuts") as typeof import("./useCalendarViewShortcuts");
const { SECONDARY_TIMEZONE_HIDDEN_TOAST_ID } =
  require("@web/timezone/dismiss-secondary-timezone") as typeof import("@web/timezone/dismiss-secondary-timezone");

const wrapper = ({ children }: PropsWithChildren) => (
  <HotkeysProvider>
    <QueryClientProvider client={createCompassQueryClient()}>
      {children}
    </QueryClientProvider>
  </HotkeysProvider>
);

beforeEach(() => {
  HotkeyManager.resetInstance();
  persistentBrowserStore.remove(STORAGE_KEYS.FIRST_EVENT_DONE);
  useShortcutShowcaseStore.setState(initialShortcutShowcaseState, true);
  useFirstEventPromptStore.setState(
    { isDone: true, isCelebrating: false },
    true,
  );
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  showStatusToast.mockClear();
  resetTimeTravelStoreForTests();
  draftActions.discard();
  useEdgeFocusStore.setState(initialEdgeFocusState, true);
  eventJumpActions.reset();
  persistentBrowserStore.remove(STORAGE_KEYS.ALL_DAY_ROW_EXPANDED);
  resetAllDayRowCollapseStoreForTests();
});

describe("useCalendarViewShortcuts", () => {
  it("invokes owner callbacks for navigation and create keys", () => {
    const onPrevPeriod = mock();
    const onNextPeriod = mock();
    const onCreateTimedEvent = mock();
    const onCreateAllDayEvent = mock();

    renderHook(
      () =>
        useCalendarViewShortcuts({
          onPrevPeriod,
          onNextPeriod,
          onCreateTimedEvent,
          onCreateAllDayEvent,
        }),
      { wrapper },
    );

    pressKey("j");
    pressKey("k");
    pressKey("c");
    pressKey("C", {
      keyDownInit: { shiftKey: true },
      keyUpInit: { shiftKey: true },
    });

    expect(onPrevPeriod).toHaveBeenCalledTimes(1);
    expect(onNextPeriod).toHaveBeenCalledTimes(1);
    expect(onCreateTimedEvent).toHaveBeenCalledTimes(1);
    expect(onCreateAllDayEvent).toHaveBeenCalledTimes(1);
  });

  it("creates a timed event with C", async () => {
    const onCreateTimedEvent = mock();

    renderHook(() => useCalendarViewShortcuts({ onCreateTimedEvent }), {
      wrapper,
    });
    pressKey("C");

    await waitFor(() => {
      expect(onCreateTimedEvent).toHaveBeenCalled();
    });
  });

  it("defers C to the first-event prompt while it is active", () => {
    useFirstEventPromptStore.setState({
      ...initialFirstEventPromptState,
      isDone: false,
    });
    const onCreateTimedEvent = mock();

    renderHook(() => useCalendarViewShortcuts({ onCreateTimedEvent }), {
      wrapper,
    });
    pressKey("C");

    expect(onCreateTimedEvent).not.toHaveBeenCalled();
  });

  it("does not create an all-day event when typing in an input", async () => {
    const onCreateAllDayEvent = mock();
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    renderHook(() => useCalendarViewShortcuts({ onCreateAllDayEvent }), {
      wrapper,
    });
    pressKey(
      "C",
      { keyDownInit: { shiftKey: true }, keyUpInit: { shiftKey: true } },
      input,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onCreateAllDayEvent).not.toHaveBeenCalled();
  });

  it("routes Shift+J/K to the window-shift handlers when the view provides them", () => {
    const onShiftViewBackward = mock();
    const onShiftViewForward = mock();

    renderHook(
      () =>
        useCalendarViewShortcuts({ onShiftViewBackward, onShiftViewForward }),
      { wrapper },
    );

    pressKey("J", {
      keyDownInit: { shiftKey: true },
      keyUpInit: { shiftKey: true },
    });
    pressKey("K", {
      keyDownInit: { shiftKey: true },
      keyUpInit: { shiftKey: true },
    });

    expect(onShiftViewBackward).toHaveBeenCalledTimes(1);
    expect(onShiftViewForward).toHaveBeenCalledTimes(1);
  });

  it("opens time travel on Z and ignores a Cmd+Z keyup replay", () => {
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "z",
        ctrlKey: true,
      }),
    );
    document.dispatchEvent(
      new KeyboardEvent("keyup", {
        bubbles: true,
        cancelable: true,
        key: "z",
        ctrlKey: false,
      }),
    );

    expect(selectTimezoneDialogOpen(useTimezoneDialogStore.getState())).toBe(
      false,
    );

    pressKey("z");

    expect(selectTimezoneDialogOpen(useTimezoneDialogStore.getState())).toBe(
      true,
    );
    expect(selectTimezoneDialogPurpose(useTimezoneDialogStore.getState())).toBe(
      "time-travel",
    );
    act(() => {
      timezoneDialogActions.close();
    });
  });

  it("clears the second timezone on Escape and shows a toast", () => {
    setTimeTravelZone("America/Denver");
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("Escape");

    expect(getTimeTravelZone()).toBeNull();
    expect(showStatusToast).toHaveBeenCalledWith(
      SECONDARY_TIMEZONE_HIDDEN_TOAST_ID,
      "Second timezone hidden",
    );
  });

  it("does not clear time travel on Escape when no secondary zone is set", () => {
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("Escape");

    expect(getTimeTravelZone()).toBeNull();
  });

  it("does not clear time travel on Escape while edge focus is active", () => {
    setTimeTravelZone("America/Denver");
    edgeFocusActions.setEdge(
      "aaaaaaaaaaaaaaaaaaaaaaaa",
      "startDate",
      "Editing start time",
    );
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("Escape");

    expect(getTimeTravelZone()).toBe("America/Denver");
  });

  it("does not clear time travel on Escape during keyboard place", () => {
    setTimeTravelZone("America/Denver");
    draftActions.startGridDraft({
      activity: "keyboardPlace",
      draft: createGridEventDraft(
        timedGridSchedule(
          new Date("2026-05-20T09:00:00.000"),
          new Date("2026-05-20T10:00:00.000"),
        ),
      ),
    });
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("Escape");

    expect(getTimeTravelZone()).toBe("America/Denver");
  });

  it("does not clear time travel on Escape while event jump is active", () => {
    setTimeTravelZone("America/Denver");
    eventJumpActions.setActive(true);
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("Escape");

    expect(getTimeTravelZone()).toBe("America/Denver");
  });

  it("toggles a busy all-day row with Shift+A and remembers the choice", () => {
    setAllDayRowCollapsible(true);
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });
    const shiftA = {
      keyDownInit: { shiftKey: true },
      keyUpInit: { shiftKey: true },
    };

    expect(readAllDayRowExpanded()).toBe(false);
    pressKey("A", shiftA);
    expect(readAllDayRowExpanded()).toBe(true);
    expect(persistentBrowserStore.get(STORAGE_KEYS.ALL_DAY_ROW_EXPANDED)).toBe(
      "true",
    );
    pressKey("A", shiftA);
    expect(readAllDayRowExpanded()).toBe(false);
  });

  it("leaves Shift+A to the Saturday jump while event jump is active", () => {
    setAllDayRowCollapsible(true);
    eventJumpActions.setActive(true);
    renderHook(() => useCalendarViewShortcuts({}), { wrapper });

    pressKey("A", {
      keyDownInit: { shiftKey: true },
      keyUpInit: { shiftKey: true },
    });

    expect(readAllDayRowExpanded()).toBe(false);
  });
});
