import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type PropsWithChildren } from "react";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  resetGoogleSyncUIStateForTests,
  setSyncingSyncIndicatorOverride,
} from "@web/auth/providers/sync.indicator.state";
import {
  resetAvailabilityStoreForTests,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import * as realUseversioncheck from "@web/components/Sidebar/SidebarActions/useVersionCheck";
import {
  initialViewState,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import { useSettingsStore } from "@web/settings/settings.store";
import { afterAll, afterEach, describe, expect, it } from "bun:test";

// mock.module is process-wide and not reliably restorable, so the real hook
// is captured up front and a flag (flipped off in afterAll) decides which
// implementation runs on each call. This lets useVersionCheck.test.ts (which
// sits alongside this file and imports the real hook) get the real
// implementation back instead of permanently inheriting this file's stub.
const actualUseVersionCheck = (
  await import("@web/components/Sidebar/SidebarActions/useVersionCheck")
).useVersionCheck;
let isVersionCheckMocked = true;

mockModuleForFile(
  "@web/components/Sidebar/SidebarActions/useVersionCheck",
  realUseversioncheck,
  {
    useVersionCheck: () =>
      isVersionCheckMocked
        ? {
            isUpdateAvailable: false,
            availableVersion: null,
            currentVersion: "test",
          }
        : actualUseVersionCheck(),
  },
);

const appVersionCheckStub = {
  useSharedAppVersionCheck: () => ({
    isUpdateAvailable: false,
    availableVersion: null,
    currentVersion: "test",
  }),
  AppVersionCheckProvider: ({ children }: PropsWithChildren) => children,
};
mockModuleForFile(
  "@web/components/Sidebar/SidebarActions/AppVersionCheckProvider",
  appVersionCheckStub,
  {
    useSharedAppVersionCheck: () => ({
      isUpdateAvailable: false,
      availableVersion: null,
      currentVersion: "test",
    }),
  },
);

afterAll(() => {
  isVersionCheckMocked = false;
});

afterEach(() => {
  act(() => resetGoogleSyncUIStateForTests());
});

const { SidebarActions } =
  require("@web/components/Sidebar/SidebarActions/SidebarActions") as typeof import("@web/components/Sidebar/SidebarActions/SidebarActions");

describe("SidebarActions", () => {
  it("opens meeting settings from the signed-in sidebar", async () => {
    const { wrapper } = createStoreWrapper();
    render(
      <SessionContext.Provider
        value={{ authenticated: true, setAuthenticated: () => {} }}
      >
        <SidebarActions sections={[]} />
      </SessionContext.Provider>,
      { wrapper },
    );
    const button = screen.getByRole("button", {
      name: "Meeting page settings",
    });
    button.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(useSettingsStore.getState().settingsPage).toBe("booking");
    expect(useSettingsStore.getState().isSettingsOpen).toBe(true);
  });

  it("shimmers the command palette icon while Google Calendar is syncing", () => {
    const { wrapper } = createStoreWrapper();
    setSyncingSyncIndicatorOverride();

    render(<SidebarActions sections={[]} />, { wrapper });

    expect(
      screen.getByRole("button", {
        name: "Open command palette, syncing in the background",
      }),
    ).toBeInTheDocument();
  });

  it("does not render the background import spinner in the sidebar", () => {
    const { wrapper } = createStoreWrapper();

    render(<SidebarActions sections={[]} />, { wrapper });

    expect(
      screen.queryByRole("button", {
        name: "Syncing Google Calendar in the background.",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Refresh" }),
    ).not.toBeInTheDocument();
  });

  it("labels the shortcuts button as a close action when shortcuts are open", () => {
    const { wrapper } = createStoreWrapper();
    viewActions.setSidebarOpen(true);
    act(() => viewActions.toggleShortcuts());

    render(<SidebarActions sections={[]} />, { wrapper });

    expect(
      screen.getByRole("button", { name: "Close shortcuts" }),
    ).toBeInTheDocument();
  });

  it("shows the shortcut level badge in the footer row", () => {
    const { wrapper } = createStoreWrapper();

    render(<SidebarActions sections={[]} />, { wrapper });

    expect(
      screen.getByRole("button", { name: /^L1, Shortcut level 1, / }),
    ).toHaveTextContent("L1");
  });

  it("groups footer controls in one leading row for tab order", () => {
    const { wrapper } = createStoreWrapper();
    const { container } = render(<SidebarActions sections={[]} />, { wrapper });

    const footer = container.firstElementChild;
    const group = footer?.firstElementChild;
    expect(group?.childElementCount).toBe(5);
    expect(group?.className).not.toContain("justify-between");
    expect(group?.className).not.toContain("flex-1");

    const labels = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label"));
    expect(labels).toEqual([
      "Open shortcuts",
      "Open settings",
      "Open command palette",
      expect.stringMatching(/^L1, Shortcut level 1,/),
    ]);
  });

  describe("Share availability", () => {
    afterEach(() => {
      resetAvailabilityStoreForTests();
      useViewStore.setState(initialViewState, true);
    });

    it("is absent unless the view can share availability", () => {
      const { wrapper } = createStoreWrapper();
      render(<SidebarActions sections={[]} />, { wrapper });
      expect(
        screen.queryByRole("button", { name: "Share availability" }),
      ).not.toBeInTheDocument();
    });

    it("starts and stops picking times", () => {
      const { wrapper } = createStoreWrapper();
      render(<SidebarActions sections={[]} showShareAvailability />, {
        wrapper,
      });
      const button = screen.getByRole("button", {
        name: "Share availability",
      });
      fireEvent.click(button);
      expect(useAvailabilityStore.getState().isPicking).toBe(true);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(button);
      expect(useAvailabilityStore.getState().isPicking).toBe(false);
    });
  });
});
