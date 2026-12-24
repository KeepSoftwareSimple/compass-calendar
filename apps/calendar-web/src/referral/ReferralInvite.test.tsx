import "@testing-library/jest-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode } from "react";
import { type ReferralSummaryResponse } from "@core/types/referral.types";
import { ReferralApi } from "@web/api/referral.api";
import { SessionContext } from "@web/auth/compass/session/session.context";
import * as Track from "@web/auth/posthog/track";
import { billingQueryKeys } from "@web/billing/billing.query";
import * as Clipboard from "@web/common/utils/clipboard/clipboard.util";
import { ReferralInvite } from "@web/referral/ReferralInvite";
import { afterEach, describe, expect, it, spyOn } from "bun:test";

const summary = (
  overrides: Partial<ReferralSummaryResponse> = {},
): ReferralSummaryResponse => ({
  code: "ABCD2345",
  url: "https://www.compasscalendar.com/?ref=ABCD2345",
  signedUp: 0,
  rewarded: 0,
  credit: { amount: 799, currency: "usd" },
  referredDiscountPending: false,
  ...overrides,
});

function renderInvite({
  authenticated = true,
  publishableKey = "pk_test_123" as string | null,
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(billingQueryKeys.config, {
    billing: {
      isConfigured: true,
      enforcement: true,
      trialLengthDays: 7,
      publishableKey,
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{ authenticated, setAuthenticated: () => {} }}
      >
        {children}
      </SessionContext.Provider>
    </QueryClientProvider>
  );
  return render(<ReferralInvite surface="billing" />, { wrapper });
}

describe("ReferralInvite", () => {
  afterEach(cleanup);

  it("shows the invite link and copies it", async () => {
    const getSummary = spyOn(ReferralApi, "getSummary").mockResolvedValue(
      summary({ signedUp: 2, rewarded: 1 }),
    );
    const copy = spyOn(Clipboard, "copyText").mockResolvedValue(true);
    const track = spyOn(Track, "track").mockImplementation(() => {});
    try {
      renderInvite();

      expect(
        await screen.findByRole("heading", {
          name: "Give a month, get a month",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Your invite link" }),
      ).toHaveValue("https://www.compasscalendar.com/?ref=ABCD2345");
      expect(
        screen.getByText("2 friends joined, 1 free month earned"),
      ).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Copy link" }));

      expect(copy).toHaveBeenCalledWith(
        "https://www.compasscalendar.com/?ref=ABCD2345",
      );
      expect(track).toHaveBeenCalledWith("referral_link_copied", {
        surface: "billing",
      });
      expect(
        await screen.findByRole("button", { name: "Copied" }),
      ).toBeInTheDocument();
    } finally {
      getSummary.mockRestore();
      copy.mockRestore();
      track.mockRestore();
    }
  });

  it("tells a referred friend their first month is free", async () => {
    const getSummary = spyOn(ReferralApi, "getSummary").mockResolvedValue(
      summary({ referredDiscountPending: true }),
    );
    try {
      renderInvite();
      expect(
        await screen.findByText(
          "A friend invited you, so your first month is free when you subscribe.",
        ),
      ).toBeInTheDocument();
    } finally {
      getSummary.mockRestore();
    }
  });

  it("stays hidden without Stripe or a session", () => {
    const getSummary = spyOn(ReferralApi, "getSummary").mockResolvedValue(
      summary(),
    );
    try {
      renderInvite({ publishableKey: null });
      renderInvite({ authenticated: false });
      expect(getSummary).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("heading", { name: "Give a month, get a month" }),
      ).not.toBeInTheDocument();
    } finally {
      getSummary.mockRestore();
    }
  });
});
