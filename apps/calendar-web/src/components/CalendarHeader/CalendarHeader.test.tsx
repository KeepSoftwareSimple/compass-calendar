import { RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import * as realUseSession from "@web/auth/compass/session/useSession";
import * as trackModule from "@web/auth/posthog/track";
import {
  resetAvailabilityStoreForTests,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import {
  initialViewState,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import {
  initialPointerHintState,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { writeShortcutUsageProfile } from "@web/shortcuts/tips/shortcut-personalization.storage";
import { resetPointerIntentSessionForTests } from "@web/views/Week/pointer-intent/pointer-intent.session";
import { CalendarHeader } from "./CalendarHeader";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const track = mock();
mockModuleForFile("@web/auth/posthog/track", trackModule, { track });

// Other web test files mock.module useSession process-wide, so pin it here.
let authenticated = false;
mockModuleForFile("@web/auth/compass/session/useSession", realUseSession, {
  useSession: () => ({ authenticated, setAuthenticated: () => {} }),
});

describe("CalendarHeader pointer teach", () => {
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

  it("pulses nav-previous when the previous arrow is clicked with the pointer", async () => {
    const onPrev = mock();
    const router = createTestRouter(
      <CalendarHeader
        label="July 2026"
        nextLabel="Next week"
        onNext={mock()}
        onPrev={onPrev}
        prevLabel="Previous week"
      />,
      { initialEntries: [ROOT_ROUTES.WEEK] },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() => {
      expect(router.state.status).toBe("idle");
    });

    fireEvent.click(screen.getByRole("button", { name: "Previous week" }), {
      detail: 1,
    });

    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(
      "pointer_hint_shown",
      expect.objectContaining({ shortcut_id: "nav-previous" }),
    );
  });
});

describe("CalendarHeader getting started", () => {
  afterEach(() => {
    authenticated = false;
  });

  const renderHeader = async (signedIn: boolean) => {
    authenticated = signedIn;
    const router = createTestRouter(
      <CalendarHeader label="July 2026" view="week" />,
      { initialEntries: [ROOT_ROUTES.WEEK] },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() => {
      expect(router.state.status).toBe("idle");
    });
  };

  it("shows Getting started to guests", async () => {
    await renderHeader(false);
    expect(
      screen.getByRole("button", { name: "Getting started" }),
    ).toBeTruthy();
  });

  it("hides Getting started once signed in", async () => {
    await renderHeader(true);
    expect(
      screen.queryByRole("button", { name: "Getting started" }),
    ).toBeNull();
  });
});

describe("CalendarHeader share availability", () => {
  afterEach(() => {
    resetAvailabilityStoreForTests();
    useViewStore.setState(initialViewState, true);
  });

  const renderView = async (view: "day" | "week" | "month" | "life") => {
    const router = createTestRouter(
      <CalendarHeader label="July 2026" view={view} />,
      { initialEntries: [ROOT_ROUTES.WEEK] },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(router.state.status).toBe("idle"));
  };

  it("opens the picker and a closed sidebar, then lets users leave", async () => {
    viewActions.setSidebarOpen(false);
    await renderView("week");
    const button = screen.getByRole("button", { name: "Share availability" });
    fireEvent.click(button);
    expect(useAvailabilityStore.getState().isPicking).toBe(true);
    expect(useViewStore.getState().sidebar.isOpen).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(useAvailabilityStore.getState().isPicking).toBe(false);
  });

  it("is available in Day view", async () => {
    await renderView("day");
    expect(
      screen.getByRole("button", { name: "Share availability" }),
    ).toBeTruthy();
  });

  it("is absent in Month view, which has no timed selection grid", async () => {
    await renderView("month");
    expect(
      screen.queryByRole("button", { name: "Share availability" }),
    ).toBeNull();
  });
});
