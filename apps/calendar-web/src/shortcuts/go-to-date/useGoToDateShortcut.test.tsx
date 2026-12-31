import { act, renderHook } from "@testing-library/react";
import * as Track from "@web/auth/posthog/track";
import {
  selectIsCmdPaletteOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { clearAppLockReasons } from "@web/shortcuts/app-lock";
import { editSequenceActions } from "@web/shortcuts/edit-sequence/edit-sequence.store";
import { useGoToDateShortcut } from "@web/shortcuts/go-to-date/useGoToDateShortcut";
import {
  CONNECTION_BANNER_SHORTCUT_KEY,
  useNoticeActionShortcut,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { eventJumpActions } from "@web/shortcuts/shift-hint/event-jump.store";
import { resetEditSequenceArm } from "@web/shortcuts/useEditSequenceShortcut";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

const pressG = (target: EventTarget = document) => {
  for (const type of ["keydown", "keyup"]) {
    target.dispatchEvent(
      new KeyboardEvent(type, { key: "g", bubbles: true, cancelable: true }),
    );
  }
};

const isPaletteOpen = () => selectIsCmdPaletteOpen(useSettingsStore.getState());

describe("useGoToDateShortcut", () => {
  beforeEach(() => {
    clearAppLockReasons();
    eventJumpActions.reset();
    resetEditSequenceArm();
    settingsActions.closeCmdPalette();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    clearAppLockReasons();
    eventJumpActions.reset();
    resetEditSequenceArm();
    settingsActions.closeCmdPalette();
    document.body.innerHTML = "";
  });

  it("opens the command palette", () => {
    renderHook(() => useGoToDateShortcut());

    act(() => {
      pressG();
    });

    expect(isPaletteOpen()).toBe(true);
  });

  it("emits handled shortcut_invoked with nav-go-to-date", () => {
    const track = spyOn(Track, "track");
    renderHook(() => useGoToDateShortcut());

    act(() => {
      pressG();
    });

    expect(track).toHaveBeenCalledWith("shortcut_invoked", {
      invocation_method: "keyboard",
      outcome: "handled",
      section: "navigate",
      shortcut_id: "nav-go-to-date",
      source: "keyboard",
    });
    track.mockRestore();
  });

  it("does nothing while the e leader is armed", () => {
    renderHook(() => useGoToDateShortcut());
    editSequenceActions.arm();

    act(() => {
      pressG();
    });

    expect(isPaletteOpen()).toBe(false);
  });

  it("lets a mounted Google reconnect notice handle G instead of opening the palette", () => {
    const onAction = mock();
    renderHook(() => {
      useGoToDateShortcut();
      useNoticeActionShortcut(CONNECTION_BANNER_SHORTCUT_KEY, onAction);
    });

    act(() => {
      pressG();
    });

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(isPaletteOpen()).toBe(false);
  });

  it("does nothing inside an input", () => {
    renderHook(() => useGoToDateShortcut());
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    act(() => {
      pressG(input);
    });

    expect(isPaletteOpen()).toBe(false);
  });
});
