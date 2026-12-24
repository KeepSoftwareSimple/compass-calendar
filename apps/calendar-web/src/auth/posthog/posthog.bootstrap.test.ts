import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as posthogUtil from "@web/auth/posthog/posthog.util";
import { resolvePosthogEnvironment } from "@web/auth/posthog/posthog-environment.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { APP_VERSION } from "@web/common/constants/version.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { afterEach, describe, expect, it, mock } from "bun:test";

const init = mock();
const register = mock();
const setPersonProperties = mock();

// Stub the SDK namespace instead of importing `posthog-js`. Loading the real
// module wraps XMLHttpRequest and collides with SuperTokens in `bun test:web`.
const posthogJsStub = {
  posthog: { init, register, setPersonProperties },
};

mockModuleForFile(
  "posthog-js",
  posthogJsStub as unknown as Record<string, unknown>,
  {
    posthog: posthogJsStub.posthog,
  },
);

mockModuleForFile("@web/auth/posthog/posthog.util", posthogUtil, {
  isPosthogEnabled: () => true,
});

const { getPosthogClient, initPosthog, resetPosthogClientForTests } =
  await import("./posthog.bootstrap");

afterEach(() => {
  resetPosthogClientForTests();
  init.mockClear();
  register.mockClear();
  setPersonProperties.mockClear();
  persistentBrowserStore.remove(STORAGE_KEYS.AD_CLICK);
  window.history.replaceState(null, "", "/");
});

describe("initPosthog", () => {
  it("has the error handlers in the bundle before init, with nothing to fetch", () => {
    const extensions = (
      window as unknown as {
        __PosthogExtensions__?: { errorWrappingFunctions?: unknown };
      }
    ).__PosthogExtensions__;

    expect(extensions?.errorWrappingFunctions).toBeDefined();
  });

  it("registers environment and version super properties", () => {
    initPosthog();

    expect(register).toHaveBeenCalledWith({
      environment: resolvePosthogEnvironment(),
      version: APP_VERSION,
    });
  });

  it("keeps an ad click on the person so server events can be attributed", () => {
    window.history.replaceState(null, "", "/?gclid=abc");
    initPosthog();

    expect(register).toHaveBeenCalledWith({ ad_gclid: "abc" });
    expect(setPersonProperties).toHaveBeenCalledWith({ ad_gclid: "abc" });
  });

  it("doesn't set the person again on later visits", () => {
    window.history.replaceState(null, "", "/?gclid=abc");
    initPosthog();
    resetPosthogClientForTests();
    setPersonProperties.mockClear();
    window.history.replaceState(null, "", "/day");
    initPosthog();

    expect(register).toHaveBeenCalledWith({ ad_gclid: "abc" });
    expect(setPersonProperties).not.toHaveBeenCalled();
  });

  it("shares the initialized client across duplicate module instances", async () => {
    initPosthog();
    resetPosthogClientForTests();
    // Module-local client cleared; global singleton from init remains.
    globalThis.__compassPosthogClient =
      posthogJsStub.posthog as unknown as import("posthog-js").PostHog;

    expect(getPosthogClient()).toBe(globalThis.__compassPosthogClient);
  });
});
