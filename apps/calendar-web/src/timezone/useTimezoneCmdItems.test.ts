import { renderHook } from "@testing-library/react";
import { act } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { formatTimeZoneAbbreviation } from "@core/timezone/format-timezone-abbreviation";
import {
  selectOverlayOpenedFromPalette,
  useSettingsStore,
} from "@web/settings/settings.store";
import {
  resetEffectiveTimeZoneStoreForTests,
  setPinnedTimeZone,
} from "@web/timezone/effective-timezone.store";
import {
  selectTimezoneDialogOpen,
  selectTimezoneDialogPurpose,
  timezoneDialogActions,
  useTimezoneDialogStore,
} from "@web/timezone/timezone-dialog.store";
import { useTimezoneCmdItems } from "@web/timezone/useTimezoneCmdItems";
import { afterEach, describe, expect, it } from "bun:test";

describe("useTimezoneCmdItems", () => {
  afterEach(() => {
    act(() => {
      resetEffectiveTimeZoneStoreForTests();
      timezoneDialogActions.close();
      useSettingsStore.setState({ overlayOpenedFromPalette: false });
    });
  });

  it("labels the command with the current zone abbreviation", () => {
    act(() => {
      setPinnedTimeZone("America/Denver");
    });

    const { result } = renderHook(() => useTimezoneCmdItems());
    expect(result.current[0]?.label).toBe(
      `Change default timezone (${formatTimeZoneAbbreviation("America/Denver")})`,
    );
  });

  it("opens the timezone picker from the command palette restore path", () => {
    const { result } = renderHook(() => useTimezoneCmdItems());
    act(() => {
      result.current[0]?.onClick?.();
    });
    expect(selectTimezoneDialogOpen(useTimezoneDialogStore.getState())).toBe(
      true,
    );
    expect(selectOverlayOpenedFromPalette(useSettingsStore.getState())).toBe(
      true,
    );
  });

  it("opens the second-timezone picker from the Show second timezone command", () => {
    const { result } = renderHook(() => useTimezoneCmdItems());
    expect(result.current[1]?.shortcut).toEqual([
      ...APP_SHORTCUT_BINDINGS.otherTimeTravel.keycaps,
    ]);
    act(() => {
      result.current[1]?.onClick?.();
    });
    expect(selectTimezoneDialogOpen(useTimezoneDialogStore.getState())).toBe(
      true,
    );
    expect(selectTimezoneDialogPurpose(useTimezoneDialogStore.getState())).toBe(
      "time-travel",
    );
    expect(selectOverlayOpenedFromPalette(useSettingsStore.getState())).toBe(
      true,
    );
  });
});
