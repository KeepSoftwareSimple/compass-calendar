import "@testing-library/jest-dom";
import { type QueryClient } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { act, type ReactElement } from "react";
import { render, screen, waitFor } from "@web/__tests__/__mocks__/mock.render";
import { createTestRouter } from "@web/__tests__/utils/providers/createTestRouter";
import { createCompassQueryClient } from "@web/api/query-client";
import { SessionContext } from "@web/auth/compass/session/session.context";
import {
  resetProviderAvailabilityForTests,
  setProviderAvailabilityForTests,
} from "@web/auth/providers/useIsProviderAvailable";
import { resetAwaitingCheckoutBannerDismissForTests } from "@web/billing/awaiting-checkout-banner.util";
import { billingQueryKeys } from "@web/billing/billing.query";
import { resetBillingGateAttentionForTests } from "@web/billing/billing-gate-attention";
import {
  checkoutCelebrationActions,
  initialCheckoutCelebrationState,
  useCheckoutCelebrationStore,
} from "@web/billing/checkout-celebration.store";
import {
  initialCheckoutPanelState,
  useCheckoutPanelStore,
} from "@web/billing/checkout-panel.store";
import { type AppAccess } from "@web/billing/useAppAccess";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import {
  initialFirstEventPromptState,
  useFirstEventPromptStore,
} from "@web/components/FirstEventPrompt/first-event.store";
import { LOCAL_MODE_CONNECT_PROMPT_MESSAGE } from "@web/components/LocalModeConnectPrompt/LocalModeConnectPrompt";
import { RootShell } from "@web/components/RootShell/RootShell";
import { useSettingsStore } from "@web/settings/settings.store";
import { pointerHintActions } from "@web/shortcuts/keyboard-only/pointer-hint.store";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

const actualAppAccessModule = await import("@web/billing/useAppAccess");
const actualUseAppAccess = actualAppAccessModule.useAppAccess;
const actualUseIsAppAccessPending = actualAppAccessModule.useIsAppAccessPending;
let isAppAccessMocked = true;
let access: AppAccess = { kind: "open" };

mock.module("@web/billing/useAppAccess", () => ({
  useAppAccess: (...args: Parameters<typeof actualUseAppAccess>) =>
    isAppAccessMocked ? access : actualUseAppAccess(...args),
  useIsAppAccessPending: () =>
    isAppAccessMocked ? false : actualUseIsAppAccessPending(),
}));

const anonymousSession = {
  authenticated: false,
  setAuthenticated: () => {},
};

const renderShell = async (
  initialPath = "/",
  {
    anonymous = false,
    queryClient,
  }: { anonymous?: boolean; queryClient?: QueryClient } = {},
) => {
  const ui: ReactElement = anonymous ? (
    <SessionContext.Provider value={anonymousSession}>
      <RootShell />
    </SessionContext.Provider>
  ) : (
    <RootShell />
  );
  const router = createTestRouter(ui, {
    initialEntries: [initialPath],
  });
  render(<div />, { router, queryClient });
  await router.load();
  return router;
};

afterAll(() => {
  isAppAccessMocked = false;
});

const awaitingCheckout: AppAccess = {
  kind: "server",
  status: "awaiting_checkout",
  isReadOnly: true,
  trialEndsAt: null,
};

describe("RootShell billing gates", () => {
  afterEach(() => {
    access = { kind: "open" };
    useCheckoutCelebrationStore.setState(initialCheckoutCelebrationState);
    useCheckoutPanelStore.setState(initialCheckoutPanelState, true);
    useSettingsStore.setState({
      isSettingsOpen: false,
      settingsPage: "accounts",
    });
    resetBillingGateAttentionForTests();
    resetAwaitingCheckoutBannerDismissForTests();
  });

  it("never gates an anonymous visitor", async () => {
    await renderShell("/", { anonymous: true });

    expect(
      screen.queryByRole("dialog", { name: "Finish starting your trial" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the explore banner instead of the billing gate while awaiting checkout", async () => {
    access = awaitingCheckout;
    await renderShell();

    expect(
      screen.getByText("Start your 7-day free trial to plan your week."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Finish starting your trial" }),
    ).not.toBeInTheDocument();
  });

  it("hides the explore banner for the session after dismiss", async () => {
    access = awaitingCheckout;
    const user = userEvent.setup();
    await renderShell("/week");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(
      screen.queryByText("Start your 7-day free trial to plan your week."),
    ).not.toBeInTheDocument();
  });

  it("shows the explore banner again after the session dismiss flag clears", async () => {
    access = awaitingCheckout;
    const user = userEvent.setup();
    await renderShell("/week");
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    resetAwaitingCheckoutBannerDismissForTests();
    await renderShell("/week");

    expect(
      screen.getByText("Start your 7-day free trial to plan your week."),
    ).toBeInTheDocument();
  });

  it("opens the trial step from the explore banner", async () => {
    const queryClient = createCompassQueryClient();
    queryClient.setQueryData(billingQueryKeys.config, {
      providers: {
        google: { signIn: false, connect: false },
        microsoft: { signIn: false, connect: false },
        apple: { signIn: false, connect: false },
      },
      billing: {
        isConfigured: true,
        enforcement: true,
        trialLengthDays: 7,
        publishableKey: "pk_test_root",
      },
    });
    access = awaitingCheckout;
    const router = await renderShell("/week", { queryClient });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Start free trial/i }));

    await waitFor(() => {
      expect(router.state.location.searchStr).toContain("auth=trial");
    });
  });

  it("dismisses the checkout celebration with Start planning", async () => {
    access = {
      kind: "server",
      status: "trialing",
      isReadOnly: false,
      trialEndsAt: "2026-09-08T00:00:00.000Z",
    };
    checkoutCelebrationActions.celebrate();
    await renderShell("/week");

    const startPlanning = screen.getByRole("button", {
      name: "Start planning",
    });
    await userEvent.click(startPlanning);

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "You're aboard!" }),
      ).not.toBeInTheDocument();
    });
  });

  it("dismisses the checkout celebration with Enter", async () => {
    access = {
      kind: "server",
      status: "trialing",
      isReadOnly: false,
      trialEndsAt: "2026-09-08T00:00:00.000Z",
    };
    checkoutCelebrationActions.celebrate();
    await renderShell("/week");
    const user = userEvent.setup();

    expect(
      screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start planning" }),
    ).toHaveFocus();
    await user.keyboard("{Enter}");

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "You're aboard!" }),
      ).not.toBeInTheDocument();
    });
  });

  it("does not gate a Stripe trial with more than 3 days left", async () => {
    access = {
      kind: "server",
      status: "trialing",
      isReadOnly: false,
      trialEndsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    };
    await renderShell("/week");

    expect(
      screen.queryByRole("dialog", { name: "Finish starting your trial" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", {
        name: "Subscribe to keep using Compass",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Add a card to keep creating events/),
    ).not.toBeInTheDocument();
  });

  it("shows the expired gate after the trial ends", async () => {
    access = {
      kind: "server",
      status: "expired",
      isReadOnly: true,
      trialEndsAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    };
    await renderShell("/week");

    expect(
      screen.getByRole("dialog", { name: "Subscribe to keep using Compass" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Add a card to keep creating events/),
    ).not.toBeInTheDocument();
  });
});

describe("RootShell calendar onboarding on /life", () => {
  beforeEach(() => {
    access = { kind: "open" };
  });

  it("does not show welcome or the practice card on /life, and does not burn flags", async () => {
    await renderShell("/life", { anonymous: true });

    expect(
      screen.queryByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", {
        name: "Create your first event",
      }),
    ).not.toBeInTheDocument();
    expect(persistentBrowserStore.get(STORAGE_KEYS.HAS_SEEN_WELCOME)).toBe(
      null,
    );
    expect(
      persistentBrowserStore.get(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE),
    ).toBe(null);
    expect(persistentBrowserStore.get(STORAGE_KEYS.FIRST_EVENT_DONE)).toBe(
      null,
    );
  });

  it("does not mount the keyboard-only pointer hint on /life", async () => {
    await renderShell("/life", { anonymous: true });

    act(() => {
      pointerHintActions.pulse({ shortcutKey: "?", source: "palette" });
    });

    expect(
      screen.queryByText(/Compass works from the keyboard/i),
    ).not.toBeInTheDocument();
  });

  describe("sign-up nudge for an engaged anonymous visitor", () => {
    beforeEach(() => {
      persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_WELCOME, "true");
      persistentBrowserStore.set(
        STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE,
        "true",
      );
      persistentBrowserStore.set(STORAGE_KEYS.FIRST_EVENT_DONE, "true");
      persistentBrowserStore.set(
        STORAGE_KEYS.ANONYMOUS_CALENDAR_WRITE_COUNT,
        "1",
      );
      useFirstEventPromptStore.setState({
        ...initialFirstEventPromptState,
        isDone: true,
      });
      setProviderAvailabilityForTests("google", "available");
    });

    afterEach(() => {
      resetProviderAvailabilityForTests();
      useFirstEventPromptStore.setState(initialFirstEventPromptState);
    });

    it("shows on /week", async () => {
      await renderShell("/week", { anonymous: true });

      expect(
        await screen.findByText(LOCAL_MODE_CONNECT_PROMPT_MESSAGE),
      ).toBeInTheDocument();
    });

    it("stays hidden on /life", async () => {
      await renderShell("/life", { anonymous: true });

      expect(
        screen.queryByText(LOCAL_MODE_CONNECT_PROMPT_MESSAGE),
      ).not.toBeInTheDocument();
    });
  });

  it("still shows welcome on /week for a first-time anonymous visitor", async () => {
    await renderShell("/week", { anonymous: true });

    expect(
      screen.getByRole("dialog", { name: "Welcome to Compass Calendar" }),
    ).toBeInTheDocument();
  });

  it("hides an in-progress practice card on /life without dismissing it", async () => {
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_WELCOME, "true");
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_SHORTCUT_SHOWCASE, "true");

    await renderShell("/life", { anonymous: true });

    expect(
      screen.queryByRole("complementary", {
        name: "Create your first event",
      }),
    ).not.toBeInTheDocument();
    expect(persistentBrowserStore.get(STORAGE_KEYS.FIRST_EVENT_DONE)).toBe(
      null,
    );
  });

  it("shows a click tip beside the first-event prompt on /week", async () => {
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_WELCOME, "true");

    await renderShell("/week", { anonymous: true });
    act(() => {
      pointerHintActions.pulse({
        shortcutKey: "c",
        source: "pointer",
        message: "Press c to create an event.",
      });
    });

    expect(
      screen.getByRole("complementary", {
        name: "Create your first event",
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Press c to create an event."),
    ).toBeInTheDocument();

    act(() => {
      pointerHintActions.hide();
    });
  });

  it("shows the first-event prompt on /week for a visitor who never saw the showcase", async () => {
    persistentBrowserStore.set(STORAGE_KEYS.HAS_SEEN_WELCOME, "true");

    await renderShell("/week", { anonymous: true });

    expect(
      screen.getByRole("complementary", {
        name: "Create your first event",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Click a time on the calendar, or add an event here."),
    ).toBeInTheDocument();
  });
});
