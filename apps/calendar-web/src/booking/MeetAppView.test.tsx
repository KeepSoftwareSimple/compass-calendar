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
import {
  resetAuthSessionStoreForTests,
  setSessionResolved,
} from "@web/auth/compass/session/auth-session.store";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  clearGuestMeetingSetupDraft,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup.util";
import {
  MEET_APP_CALENDAR_LINK_LABEL,
  MEET_APP_CALENDAR_NUDGE,
  MEET_APP_DOCUMENT_TITLE,
  MEET_APP_SIGNED_OUT,
  MEET_APP_START_SETUP,
  MeetAppView,
  MOBILE_MEET_CALENDAR_NUDGE,
  MOBILE_MEET_GUEST_INTRO,
} from "@web/booking/MeetAppView";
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

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const originalUserAgent = navigator.userAgent;
const setUserAgent = (value: string) => {
  Object.defineProperty(window.navigator, "userAgent", {
    value,
    configurable: true,
    writable: true,
  });
};

async function renderGuestView(authenticated = false) {
  testRouter = createTestRouter(
    <HotkeysProvider>
      <SessionContext.Provider
        value={{ authenticated, setAuthenticated: () => {} }}
      >
        <AuthModalProvider>
          <MeetAppView />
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

describe("MeetAppView on a phone", () => {
  beforeEach(() => {
    setUserAgent(IPHONE_UA);
    writeGuestMeetingSetupDraft({
      ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      slug: "guest-host",
    });
    settingsActions.beginGuestMeetingSetup();
  });

  afterEach(() => {
    setUserAgent(originalUserAgent);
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

describe("MeetAppView on a computer", () => {
  afterEach(() => {
    resetAuthSessionStoreForTests();
  });

  it("gives a signed-in host a way over to Compass Calendar", async () => {
    await renderGuestView(true);

    expect(
      screen.getByRole("heading", { name: "Your meeting page" }),
    ).toBeInTheDocument();
    const calendarLinks = screen.getAllByRole("link", {
      name: MEET_APP_CALENDAR_LINK_LABEL,
    });
    expect(calendarLinks).toHaveLength(2);
    for (const link of calendarLinks) {
      expect(link).toHaveAttribute("href", "/week");
    }
    expect(
      screen.getByText(MEET_APP_CALENDAR_NUDGE, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(MOBILE_MEET_CALENDAR_NUDGE),
    ).not.toBeInTheDocument();
  });

  it("asks a signed-out visitor to log in", async () => {
    setSessionResolved(true);
    await renderGuestView();

    expect(screen.getByText(MEET_APP_SIGNED_OUT)).toBeInTheDocument();
    // Only the footer line links to the calendar; the header link is for hosts.
    expect(
      screen.getAllByRole("link", { name: MEET_APP_CALENDAR_LINK_LABEL }),
    ).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });

  it("lets a signed-out visitor start the setup without an account", async () => {
    setSessionResolved(true);
    await renderGuestView();

    await userEvent.click(
      screen.getByRole("button", { name: MEET_APP_START_SETUP }),
    );

    expect(selectGuestMeetingSetupActive(useSettingsStore.getState())).toBe(
      true,
    );
    expect(
      await screen.findByText(MOBILE_MEET_GUEST_INTRO),
    ).toBeInTheDocument();
    // No "your account" line while they have no account yet.
    expect(
      screen.queryByText(MEET_APP_CALENDAR_NUDGE, { exact: false }),
    ).not.toBeInTheDocument();
  });

  it("offers to resume a saved guest draft after refresh", async () => {
    setSessionResolved(true);
    writeGuestMeetingSetupDraft({
      ...buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      slug: "saved-guest-address",
    });
    await renderGuestView();

    expect(
      screen.getByText("Your meeting page draft is saved in this browser."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Resume meeting setup" }),
    );
    expect(await screen.findByLabelText("Page address")).toHaveValue(
      "saved-guest-address",
    );
  });

  it("names the tab Compass Meetings", async () => {
    setSessionResolved(true);
    await renderGuestView();

    expect(document.title).toBe(MEET_APP_DOCUMENT_TITLE);
  });
});
