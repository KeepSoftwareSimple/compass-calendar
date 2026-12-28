import "@testing-library/jest-dom";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStoreWrapper } from "@web/__tests__/render-with-store";
import { createMockConnection } from "@web/__tests__/utils/factories/calendar.factory";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import {
  resetAuthSessionStoreForTests,
  setSessionResolved,
} from "@web/auth/compass/session/auth-session.store";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { userMetadataActions } from "@web/auth/state/user-metadata.store";
import { AuthModalProvider } from "@web/components/AuthModal/AuthModalProvider";
import {
  MOBILE_CALENDAR_CONNECT_TITLE,
  MOBILE_CALENDAR_SIGNED_OUT_TITLE,
  MobileCalendarView,
} from "@web/views/Mobile/MobileCalendarView";
import { MOBILE_CALENDAR_DESKTOP_NOTE } from "@web/views/Mobile/MobileDesktopNote";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

let testRouter: ReturnType<typeof createTestRouter>;

async function renderView(authenticated: boolean) {
  testRouter = createTestRouter(
    <HotkeysProvider>
      <SessionContext.Provider
        value={{ authenticated, setAuthenticated: () => {} }}
      >
        <AuthModalProvider>
          <MobileCalendarView />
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

describe("MobileCalendarView", () => {
  beforeEach(() => {
    setSessionResolved(true);
  });

  afterEach(() => {
    resetAuthSessionStoreForTests();
    userMetadataActions.clear();
  });

  it("asks a signed-out visitor to sign up and points to the computer", async () => {
    const user = userEvent.setup({ delay: null });
    await renderView(false);

    expect(
      screen.getByRole("heading", { name: MOBILE_CALENDAR_SIGNED_OUT_TITLE }),
    ).toBeInTheDocument();
    expect(screen.getByText(MOBILE_CALENDAR_DESKTOP_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your day" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Sign up free" }));
    await waitFor(() => {
      expect(testRouter.state.location.search).toMatchObject({
        auth: "signup",
      });
    });
  });

  it("asks a new account with no calendar to connect one", async () => {
    userMetadataActions.set({ connections: [] });
    await renderView(true);

    expect(
      screen.getByRole("heading", { name: MOBILE_CALENDAR_CONNECT_TITLE }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your day" })).toBeNull();
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("shows the day once a calendar is connected", async () => {
    userMetadataActions.set({
      connections: [createMockConnection("ahab@pequod.com")],
    });
    await renderView(true);

    expect(
      screen.getByRole("region", { name: "Your day" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: MOBILE_CALENDAR_CONNECT_TITLE }),
    ).toBeNull();
    expect(screen.getByText(MOBILE_CALENDAR_DESKTOP_NOTE)).toBeInTheDocument();
  });
});
