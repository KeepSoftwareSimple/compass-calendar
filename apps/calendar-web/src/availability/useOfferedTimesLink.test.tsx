import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { type PropsWithChildren } from "react";
import { SessionContext } from "@web/auth/compass/session/session.context";
import { billingQueryKeys } from "@web/billing/billing.query";
import { bookingQueryKeys } from "@web/booking/booking.query";
import { useOfferedTimesLink } from "./useOfferedTimesLink";
import { describe, expect, it } from "bun:test";

const bookingUrl = "https://www.compasscalendar.com/meet/ada";

function renderLink({
  authenticated = true,
  enabled = true,
  isReadOnly = true,
}: {
  authenticated?: boolean;
  enabled?: boolean;
  isReadOnly?: boolean;
} = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(bookingQueryKeys.page, { bookingUrl, enabled });
  client.setQueryData(billingQueryKeys.config, {
    billing: { enforcement: true, isConfigured: true },
  });
  client.setQueryData(billingQueryKeys.status, {
    subscriptionStatus: isReadOnly ? "none" : "active",
    isReadOnly,
    trialEndsAt: null,
  });
  return renderHook(() => useOfferedTimesLink(true), {
    wrapper: ({ children }: PropsWithChildren) => (
      <SessionContext.Provider
        value={{ authenticated, setAuthenticated: () => {} }}
      >
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </SessionContext.Provider>
    ),
  }).result;
}

describe("useOfferedTimesLink", () => {
  it("does not offer a one-time link to free hosts, but keeps the live reusable link", () => {
    expect(renderLink().current).toMatchObject({
      canLink: false,
      publicPageUrl: bookingUrl,
    });
  });

  it("does not offer a disabled reusable page, but a full plan can make a one-time link", () => {
    expect(
      renderLink({ enabled: false, isReadOnly: false }).current,
    ).toMatchObject({
      canLink: true,
      publicPageUrl: null,
    });
  });

  it("never exposes a cached host link to a signed-out visitor", () => {
    expect(renderLink({ authenticated: false }).current).toMatchObject({
      canLink: false,
      pageUrl: null,
      publicPageUrl: null,
    });
  });
});
