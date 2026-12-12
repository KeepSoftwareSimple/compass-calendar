import "@testing-library/jest-dom";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildDefaultAdminPutInput } from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  clearGuestMeetingSetupDraft,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup.util";
import {
  MOBILE_MEET_CALENDAR_NUDGE,
  MOBILE_MEET_GUEST_INTRO,
  MobileMeetView,
} from "@web/booking/MobileMeetView";
import { AuthModalProvider } from "@web/components/AuthModal/AuthModalProvider";
import {
  selectGuestMeetingSetupActive,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

let testRouter: ReturnType<typeof createTestRouter>;
const actualRouters = await import("@web/routers");
mockModuleForFile("@web/routers", actualRouters, {
  router: {
    navigate: (
      opts: Parameters<ReturnType<typeof createTestRouter>["navigate"]>[0],
    ) => {
      if (testRouter == null) {
        throw new Error("testRouter is not initialized");
      }
      return testRouter.navigate(opts);
    },
  },
});

async function renderGuestView() {
  testRouter = createTestRouter(
    <HotkeysProvider>
      <SessionContext.Provider
        value={{ authenticated: false, setAuthenticated: () => {} }}
      >
        <AuthModalProvider>
          <MobileMeetView />
        </AuthModalProvider>
      </SessionContext.Provider>
    </HotkeysProvider>,
  );
  const { wrapper } = createStoreWrapper();
  render(<RouterProvider router={testRouter} />, { wrapper });
  await waitFor(() => {
    expect(testRouter.state.status).toBe("idle");
  });
}

describe("MobileMeetView", () => {
  beforeEach(() => {
    writeGuestMeetingSetupDraft({
      ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      slug: "guest-host",
    });
    settingsActions.beginGuestMeetingSetup();
  });

  afterEach(() => {
    settingsActions.closeSettings();
    clearGuestMeetingSetupDraft();
  });

  it("walks a phone visitor through setup and into sign-up", async () => {
    const user = userEvent.setup({ delay: null });
    await renderGuestView();

    expect(
      screen.getByRole("heading", { name: "Your meeting page" }),
    ).toBeInTheDocument();
    expect(screen.getByText(MOBILE_MEET_GUEST_INTRO)).toBeInTheDocument();
    expect(screen.getByText(MOBILE_MEET_CALENDAR_NUDGE)).toBeInTheDocument();

    await user.click(
      await screen.findByRole("button", {
        name: /^(Use this address|Continue)/,
      }),
    );
    await user.click(screen.getByRole("button", { name: /^Continue/ }));
    await user.click(screen.getByRole("button", { name: /^Continue/ }));
    await screen.findByText("Step 4 of 4");
    await user.click(
      screen.getByRole("button", { name: "Publish your meeting page" }),
    );

    await waitFor(() => {
      expect(testRouter.state.location.search).toMatchObject({
        auth: "signup",
      });
    });
    // The hand-off closes the Settings modal on a computer; the phone view
    // keeps the wizard and its draft in place under the sign-up sheet.
    expect(selectGuestMeetingSetupActive(useSettingsStore.getState())).toBe(
      true,
    );
    expect(screen.getByText("Step 4 of 4")).toBeInTheDocument();
  });

  it("lets a returning host log in", async () => {
    const user = userEvent.setup({ delay: null });
    await renderGuestView();

    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(testRouter.state.location.search).toMatchObject({
        auth: "login",
      });
    });
  });
});
