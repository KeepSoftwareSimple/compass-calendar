import { AuthApi, OAuthExchangeTimeoutError } from "@web/api/auth.api";
import { BaseApi } from "@web/api/base/base.api";
import { afterEach, describe, expect, it, jest, spyOn } from "bun:test";

describe("AuthApi.loginOrSignup", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("aborts a stalled OAuth exchange after a minute", async () => {
    jest.useFakeTimers();
    const request: { signal?: AbortSignal } = {};
    const post = spyOn(BaseApi, "post").mockImplementation(
      (_url, _data, config) =>
        new Promise<never>((_resolve, reject) => {
          request.signal = config?.signal;
          request.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    try {
      const exchange = AuthApi.loginOrSignup({
        thirdPartyId: "google",
        clientType: "web",
        redirectURIInfo: {
          redirectURIOnProviderDashboard:
            "https://example.com/auth/google/callback",
          redirectURIQueryParams: { code: "test-code", state: "test-state" },
        },
      });
      const assertion = exchange.catch((error: unknown) => error);
      await Promise.resolve();

      expect(request.signal?.aborted).toBe(false);
      jest.advanceTimersByTime(60_000);
      expect(request.signal?.aborted).toBe(true);
      expect(await assertion).toBeInstanceOf(OAuthExchangeTimeoutError);
      expect(post).toHaveBeenCalledTimes(1);
    } finally {
      post.mockRestore();
    }
  });
});
