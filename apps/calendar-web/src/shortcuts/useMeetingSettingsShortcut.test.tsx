import { HotkeyManager, HotkeysProvider } from "@tanstack/react-hotkeys";
import { act, renderHook } from "@testing-library/react";
import { type PropsWithChildren } from "react";
import { pressKey } from "@web/__tests__/utils/keyboard.test.util";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  initialSettingsState,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useMeetingSettingsShortcut } from "@web/shortcuts/useGlobalShortcuts";
import { beforeEach, describe, expect, it } from "bun:test";

const wrapperFor =
  (authenticated: boolean) =>
  ({ children }: PropsWithChildren) => (
    <SessionContext.Provider
      value={{ authenticated, setAuthenticated: () => {} }}
    >
      <HotkeysProvider>{children}</HotkeysProvider>
    </SessionContext.Provider>
  );

const pressMeetingSettings = (target: Element | Document = document) => {
  act(() => pressKey("/", {}, target));
};

describe("useMeetingSettingsShortcut", () => {
  beforeEach(() => {
    HotkeyManager.resetInstance();
    useSettingsStore.setState(initialSettingsState, true);
  });

  it("opens meeting page settings, and the same keys close them", () => {
    renderHook(() => useMeetingSettingsShortcut(true), {
      wrapper: wrapperFor(true),
    });

    pressMeetingSettings();
    expect(useSettingsStore.getState()).toMatchObject({
      isSettingsOpen: true,
      settingsPage: "booking",
    });

    pressMeetingSettings();
    expect(useSettingsStore.getState().isSettingsOpen).toBe(false);
  });

  it("switches an open Settings window to the meeting page tab", () => {
    renderHook(() => useMeetingSettingsShortcut(true), {
      wrapper: wrapperFor(true),
    });
    useSettingsStore.setState({
      isSettingsOpen: true,
      settingsPage: "accounts",
    });

    pressMeetingSettings();
    expect(useSettingsStore.getState()).toMatchObject({
      isSettingsOpen: true,
      settingsPage: "booking",
    });
  });

  it("leaves a typed slash alone", () => {
    renderHook(() => useMeetingSettingsShortcut(true), {
      wrapper: wrapperFor(true),
    });
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();

    pressMeetingSettings(input);
    expect(useSettingsStore.getState().isSettingsOpen).toBe(false);
    input.remove();
  });

  it("does nothing for a guest, who has no meeting page icon either", () => {
    renderHook(() => useMeetingSettingsShortcut(true), {
      wrapper: wrapperFor(false),
    });

    pressMeetingSettings();
    expect(useSettingsStore.getState().isSettingsOpen).toBe(false);
  });
});
