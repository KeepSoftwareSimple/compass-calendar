import { RouterProvider } from "@tanstack/react-router";
import { render, waitFor } from "@testing-library/react";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { useGuestMeetingSetupEntry } from "@web/booking/useGuestMeetingSetupEntry";
import {
  selectGuestMeetingSetupActive,
  selectIsSettingsOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { afterEach, describe, expect, it } from "bun:test";

function Probe() {
  useGuestMeetingSetupEntry();
  return null;
}

async function renderEntry() {
  const router = createTestRouter(
    <SessionContext.Provider
      value={{ authenticated: false, setAuthenticated: () => {} }}
    >
      <Probe />
    </SessionContext.Provider>,
    { initialEntries: ["/?meetingSetup=1"] },
  );
  render(<RouterProvider router={router} />);
  await waitFor(() => {
    expect(router.state.status).toBe("idle");
  });
  return router;
}

describe("useGuestMeetingSetupEntry", () => {
  afterEach(() => {
    settingsActions.closeSettings();
  });

  it("opens the guest wizard and consumes the flag", async () => {
    const router = await renderEntry();

    await waitFor(() => {
      expect(selectGuestMeetingSetupActive(useSettingsStore.getState())).toBe(
        true,
      );
    });
    expect(selectIsSettingsOpen(useSettingsStore.getState())).toBe(true);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });
});
