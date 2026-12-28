import { RouterProvider } from "@tanstack/react-router";
import { render, waitFor } from "@testing-library/react";
import { buildDefaultAdminPutInput } from "@core/types/booking.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  clearGuestMeetingSetupDraft,
  isGuestMeetingSetupPaidIntent,
  writeGuestMeetingSetupDraft,
} from "@web/booking/guest-meeting-setup-draft.util";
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

async function renderEntry(path = "/?meetingSetup=1") {
  const router = createTestRouter(
    <SessionContext.Provider
      value={{ authenticated: false, setAuthenticated: () => {} }}
    >
      <Probe />
    </SessionContext.Provider>,
    { initialEntries: [path] },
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
    clearGuestMeetingSetupDraft();
  });

  it.each([
    "consultants_paid_setup",
    "pricing_paid_setup",
    "homepage_paid_setup",
  ])(
    "remembers explicit source %s before consuming entry flag",
    async (source) => {
      writeGuestMeetingSetupDraft(
        buildDefaultAdminPutInput(TimeZoneSchema.parse("UTC")),
      );
      const router = await renderEntry(
        `/meetings?meetingSetup=1&from=${source}`,
      );
      await waitFor(() => {
        expect(selectGuestMeetingSetupActive(useSettingsStore.getState())).toBe(
          true,
        );
        expect(router.state.location.search).not.toHaveProperty("meetingSetup");
      });
      expect(isGuestMeetingSetupPaidIntent()).toBe(true);
    },
  );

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
