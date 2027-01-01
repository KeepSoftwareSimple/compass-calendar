import { grantChatgptMeasurement } from "@web/auth/posthog/ad-click.util";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import * as posthogUtil from "@web/auth/posthog/posthog.util";
import { resolvePosthogEnvironment } from "@web/auth/posthog/posthog-environment.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { APP_VERSION } from "@web/common/constants/version.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import { afterEach, describe, expect, it, mock } from "bun:test";

const init = mock();
const register = mock();
const unregister = mock();
const setPersonProperties = mock();

// Stub the SDK namespace instead of importing `posthog-js`. Loading the real
// module wraps XMLHttpRequest and collides with SuperTokens in `bun test:web`.
const posthogJsStub = {
  posthog: { init, register, unregister, setPersonProperties },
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
  unregister.mockClear();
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

    const click = {
      ad_gclid: "abc",
      ad_click_kind: "gclid",
      ad_click_at: expect.any(Number),
    };
    expect(register).toHaveBeenCalledWith(click);
    expect(setPersonProperties).toHaveBeenCalledWith(click);
    expect(unregister).toHaveBeenCalledWith("ad_fbc");
    expect(unregister).not.toHaveBeenCalledWith("ad_gclid");
  });

  it("registers a ChatGPT click for the acquired host without a new ad pixel", () => {
    window.history.replaceState(
      null,
      "",
      "/meetings?utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings&oppref=ref%2B%2F%3D",
    );
    expect(grantChatgptMeasurement(window.location.search, Date.now())).toBe(
      true,
    );
    window.history.replaceState(
      null,
      "",
      "/meetings?utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings",
    );
    initPosthog();

    const click = {
      ad_oppref: "ref+/=",
      ad_click_kind: "oppref",
      ad_click_campaign: "consultants_meetings",
      ad_measurement_consent_at: expect.any(Number),
      ad_click_at: expect.any(Number),
    };
    expect(register).toHaveBeenCalledWith(click);
    expect(setPersonProperties).not.toHaveBeenCalled();
    expect(window.location.search).not.toContain("oppref");
    expect(unregister).toHaveBeenCalledWith("ad_gclid");
    expect(unregister).not.toHaveBeenCalledWith("ad_oppref");
  });

  it("does not carry a prior consented click into a direct ad URL", () => {
    const tagged =
      "?oppref=old&utm_source=chatgpt&utm_medium=paid&utm_campaign=consultants_meetings";
    expect(grantChatgptMeasurement(tagged, Date.now())).toBe(true);
    window.history.replaceState(null, "", "/meetings?oppref=new");
    initPosthog();
    expect(unregister).toHaveBeenCalledWith("ad_oppref");
    expect(window.location.search).not.toContain("oppref");
    expect(persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK)).toBeNull();
  });

  it("doesn't set the person again on later visits", () => {
    window.history.replaceState(null, "", "/?gclid=abc");
    initPosthog();
    resetPosthogClientForTests();
    setPersonProperties.mockClear();
    window.history.replaceState(null, "", "/day");
    initPosthog();

    expect(register).toHaveBeenCalledWith({
      ad_gclid: "abc",
      ad_click_kind: "gclid",
      ad_click_at: expect.any(Number),
    });
    expect(setPersonProperties).not.toHaveBeenCalled();
  });

  it("unregisters expired click superproperties held by the SDK", () => {
    persistentBrowserStore.set(
      STORAGE_KEYS.AD_CLICK,
      JSON.stringify({
        param: "gclid",
        id: "old",
        at: Date.now() - 91 * 24 * 60 * 60 * 1000,
      }),
    );
    initPosthog();
    expect(unregister).toHaveBeenCalledWith("ad_gclid");
    expect(unregister).toHaveBeenCalledWith("ad_click_at");
    expect(persistentBrowserStore.get(STORAGE_KEYS.AD_CLICK)).toBeNull();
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
