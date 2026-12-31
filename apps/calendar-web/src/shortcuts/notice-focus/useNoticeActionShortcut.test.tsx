import { HotkeyManager, HotkeysProvider } from "@tanstack/react-hotkeys";
import { renderHook } from "@testing-library/react";
import { type ReactNode } from "react";
import { pressKey } from "@web/__tests__/utils/keyboard.test.util";
import { clearAppLockReasons, setAppLockReason } from "@web/shortcuts/app-lock";
import { useNoticeActionShortcut } from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { resetReleaseToRun } from "@web/shortcuts/release-to-run";
import { eventJumpActions } from "@web/shortcuts/shift-hint/event-jump.store";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const wrapper = ({ children }: { children: ReactNode }) => (
  <HotkeysProvider>{children}</HotkeysProvider>
);

describe("useNoticeActionShortcut", () => {
  beforeEach(() => {
    HotkeyManager.resetInstance();
    clearAppLockReasons();
    eventJumpActions.reset();
    document.body.removeAttribute("data-app-locked");
  });

  afterEach(() => {
    resetReleaseToRun();
    clearAppLockReasons();
    eventJumpActions.reset();
  });

  it("runs the action on the bound key", () => {
    const onClick = mock();
    renderHook(() => useNoticeActionShortcut("S", onClick), { wrapper });

    pressKey("S");

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("waits for the key's release, and drops it if the notice unmounts", () => {
    const onClick = mock();
    const { unmount } = renderHook(
      () => useNoticeActionShortcut("S", onClick),
      { wrapper },
    );
    const down = (type: "keydown" | "keyup") =>
      document.dispatchEvent(
        new KeyboardEvent(type, { key: "S", bubbles: true, cancelable: true }),
      );

    down("keydown");
    expect(onClick).not.toHaveBeenCalled();
    down("keyup");
    expect(onClick).toHaveBeenCalledTimes(1);

    down("keydown");
    unmount();
    down("keyup");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does nothing when no key is bound or the binding is disabled", () => {
    const onClick = mock();
    renderHook(() => useNoticeActionShortcut(undefined, onClick), { wrapper });
    pressKey("1");
    pressKey("S");
    expect(onClick).not.toHaveBeenCalled();

    renderHook(
      () => useNoticeActionShortcut("S", onClick, { enabled: false }),
      {
        wrapper,
      },
    );
    pressKey("S");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("yields while app-locked or event jump is active", () => {
    const onClick = mock();
    renderHook(() => useNoticeActionShortcut("G", onClick), { wrapper });

    setAppLockReason("commandPalette", true);
    pressKey("G");
    expect(onClick).not.toHaveBeenCalled();
    clearAppLockReasons();

    eventJumpActions.setActive(true);
    pressKey("G");
    expect(onClick).not.toHaveBeenCalled();
  });
});
