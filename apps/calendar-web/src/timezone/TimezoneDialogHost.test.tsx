import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import {
  selectIsCmdPaletteOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { resetTimeTravelStoreForTests } from "@web/timezone/time-travel.store";
import {
  selectTimezoneDialogOpen,
  timezoneDialogActions,
  useTimezoneDialogStore,
} from "@web/timezone/timezone-dialog.store";
import { TimezoneDialogHost } from "./TimezoneDialogHost";
import { afterEach, describe, expect, it } from "bun:test";

describe("TimezoneDialogHost", () => {
  afterEach(() => {
    act(() => {
      timezoneDialogActions.close();
      resetTimeTravelStoreForTests();
      useSettingsStore.setState({
        isCmdPaletteOpen: false,
        overlayOpenedFromPalette: false,
      });
    });
  });

  it("renders nothing while closed", () => {
    render(<TimezoneDialogHost />);

    expect(
      screen.queryByRole("combobox", { name: "Search timezones" }),
    ).not.toBeInTheDocument();
  });

  it("loads the picker on first open and focuses search", async () => {
    render(<TimezoneDialogHost />);

    act(() => {
      timezoneDialogActions.open();
    });

    expect(
      await screen.findByRole("combobox", { name: "Search timezones" }),
    ).toHaveFocus();
  });

  it("closes without reopening the palette after choosing a zone", async () => {
    const user = userEvent.setup();
    render(<TimezoneDialogHost />);
    act(() => {
      settingsActions.markOverlayOpenedFromPalette();
      timezoneDialogActions.open("time-travel");
    });

    await user.type(
      await screen.findByRole("combobox", { name: "Search timezones" }),
      "Denver",
    );
    await user.keyboard("{Enter}");

    expect(selectTimezoneDialogOpen(useTimezoneDialogStore.getState())).toBe(
      false,
    );
    expect(selectIsCmdPaletteOpen(useSettingsStore.getState())).toBe(false);
  });

  it("returns to the palette when dismissed without choosing", async () => {
    const user = userEvent.setup();
    render(<TimezoneDialogHost />);
    act(() => {
      settingsActions.markOverlayOpenedFromPalette();
      timezoneDialogActions.open("time-travel");
    });

    await screen.findByRole("combobox", { name: "Search timezones" });
    await user.keyboard("{Escape}");

    expect(selectIsCmdPaletteOpen(useSettingsStore.getState())).toBe(true);
  });
});
