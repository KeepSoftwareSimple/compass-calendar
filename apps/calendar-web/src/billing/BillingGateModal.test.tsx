import "@testing-library/jest-dom";
import { HotkeyManager, HotkeysProvider } from "@tanstack/react-hotkeys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BillingApi } from "@web/api/billing.api";
import { SessionContext } from "@web/auth/compass/session/session.context";
import * as Track from "@web/auth/posthog/track";
import { billingQueryKeys } from "@web/billing/billing.query";
import { resetBillingGateAttentionForTests } from "@web/billing/billing-gate-attention";
import {
  initialCheckoutCelebrationState,
  useCheckoutCelebrationStore,
} from "@web/billing/checkout-celebration.store";
import {
  checkoutPanelActions,
  initialCheckoutPanelState,
  useCheckoutPanelStore,
} from "@web/billing/checkout-panel.store";
import {
  type EmbeddedCheckoutProps,
  setEmbeddedCheckoutForTests,
} from "@web/billing/embedded-checkout/embedded-checkout.seam";
import { TRIAL_START_PRIMARY_LABEL } from "@web/billing/TrialStartAsk";
import { BillingGateModal } from "./BillingGateModal";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

function FakeCheckout({ onComplete }: EmbeddedCheckoutProps) {
  return (
    <button type="button" onClick={onComplete}>
      Complete checkout
    </button>
  );
}

const GATE_CONFIG = {
  providers: {
    google: { signIn: false, connect: false },
    microsoft: { signIn: false, connect: false },
    apple: { signIn: false, connect: false },
  },
  billing: {
    isConfigured: true,
    enforcement: true,
    trialLengthDays: 7,
    publishableKey: "pk_test_gate",
  },
};

const renderGate = (status = "awaiting_checkout") => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(billingQueryKeys.config, GATE_CONFIG);
  queryClient.setQueryData(billingQueryKeys.status, {
    subscriptionStatus: status,
    trialEndsAt: null,
    isReadOnly: status === "awaiting_checkout",
    cancelAtPeriodEnd: false,
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <HotkeysProvider>
        <SessionContext.Provider
          value={{ authenticated: true, setAuthenticated: () => {} }}
        >
          <BillingGateModal status={status} />
        </SessionContext.Provider>
      </HotkeysProvider>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
};

describe("BillingGateModal", () => {
  beforeEach(() => {
    HotkeyManager.resetInstance();
    document.body.removeAttribute("data-app-locked");
    setEmbeddedCheckoutForTests(FakeCheckout);
  });

  afterEach(() => {
    useCheckoutPanelStore.setState(initialCheckoutPanelState, true);
    useCheckoutCelebrationStore.setState(initialCheckoutCelebrationState, true);
    resetBillingGateAttentionForTests();
  });

  it("starts a no-card trial without opening checkout", async () => {
    const status = {
      subscriptionStatus: "trialing" as const,
      trialEndsAt: "2030-01-01T00:00:00.000Z",
      isReadOnly: false,
      cancelAtPeriodEnd: false,
      isCardlessTrial: true,
    };
    using start = spyOn(BillingApi, "startTrial").mockResolvedValue(status);
    const user = userEvent.setup();
    const { queryClient } = renderGate();
    await user.click(
      screen.getByRole("button", { name: TRIAL_START_PRIMARY_LABEL }),
    );
    await waitFor(() =>
      expect(queryClient.getQueryData(billingQueryKeys.status)).toEqual(status),
    );
    expect(start).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("button", { name: "Complete checkout" }),
    ).not.toBeInTheDocument();
  });

  it("shows shortcut keycaps without autofocusing Start free trial", () => {
    renderGate();

    expect(
      screen.getByRole("button", { name: TRIAL_START_PRIMARY_LABEL }),
    ).not.toHaveFocus();
    expect(
      within(
        screen.getByRole("button", { name: TRIAL_START_PRIMARY_LABEL }),
      ).getByText("S"),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Export my data" }),
    ).not.toBeInTheDocument();
  });

  it("states that no card is required and the trial ends automatically", () => {
    renderGate();
    expect(
      screen.getByText(/No card required.*automatically after 7 days/),
    ).toBeInTheDocument();
  });

  it("does not dismiss on Escape and starts the trial with S", async () => {
    using start = spyOn(BillingApi, "startTrial").mockResolvedValue({
      subscriptionStatus: "trialing",
      trialEndsAt: "2030-01-01T00:00:00.000Z",
      isReadOnly: false,
      cancelAtPeriodEnd: false,
      isCardlessTrial: true,
    });
    const user = userEvent.setup();
    renderGate();
    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("dialog", { name: "Finish starting your trial" }),
    ).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
    await user.keyboard("s");
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  });

  it("attributes a conversion to the shortcut toast that opened Checkout", async () => {
    const track = spyOn(Track, "track");
    const user = userEvent.setup();
    renderGate();
    act(() => {
      checkoutPanelActions.open({
        kind: "shortcut_prompt",
        featureArea: "event_creation",
        actionId: "calendar.create_timed_event",
      });
    });

    await user.click(
      await screen.findByRole("button", { name: "Complete checkout" }),
    );

    const attribution = {
      source: "shortcut_prompt",
      feature_area: "event_creation",
      action_id: "calendar.create_timed_event",
    };
    expect(track).toHaveBeenCalledWith("trial_converted", {
      ...attribution,
      trial: true,
    });
    expect(track).toHaveBeenCalledWith(
      "billing_gate_shortcut_converted",
      attribution,
    );
    expect(useCheckoutPanelStore.getState().source).toBeNull();
    track.mockRestore();
  });

  it("offers subscribe only once the trial is spent", () => {
    renderGate("canceled");

    expect(
      screen.queryByRole("button", { name: /Look around first/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Manage billing" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Subscribe" }),
    ).toBeInTheDocument();
  });

  it("does not start the trial on plain Enter", async () => {
    using start = spyOn(BillingApi, "startTrial");
    const user = userEvent.setup();
    renderGate();

    await user.keyboard("{Enter}");
    expect(start).not.toHaveBeenCalled();

    expect(
      screen.queryByRole("button", { name: "Complete checkout" }),
    ).not.toBeInTheDocument();
  });

  it("opens checkout after expiry from Subscribe", async () => {
    const user = userEvent.setup();
    renderGate("expired");
    await user.click(screen.getByRole("button", { name: "Subscribe" }));
    expect(
      screen.getByRole("button", { name: "Complete checkout" }),
    ).toBeInTheDocument();
  });
});
