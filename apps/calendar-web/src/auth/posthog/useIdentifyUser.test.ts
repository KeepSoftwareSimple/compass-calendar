import { renderHook } from "@testing-library/react";
import {
  captureAdClickProperties,
  clearAdClickState,
  recordAdClickOwner,
} from "@web/auth/posthog/ad-click.util";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

const identify = mock();
const register = mock();
const reset = mock();
const getProperty = mock(() => undefined as string | undefined);
const usePostHog = mock(() => ({
  identify,
  register,
  reset,
  get_property: getProperty,
}));

// bun's mock.module is global and leaks into every other test file in the
// run. Spread the real module so unrelated suites (e.g. anything rendering
// PostHogProvider) still see its full surface, and only override usePostHog
// while this file runs - the flag flips back to the real implementation in
// afterAll.
const actualPosthogReact = {
  ...(await import("@web/auth/posthog/posthog-react")),
};
let isUsePostHogMocked = true;

mock.module("@web/auth/posthog/posthog-react", () => ({
  ...actualPosthogReact,
  usePostHog: () => {
    const impl = isUsePostHogMocked
      ? usePostHog
      : actualPosthogReact.usePostHog;
    return impl();
  },
}));

afterAll(() => {
  isUsePostHogMocked = false;
});

const { useIdentifyUser } = await import("./useIdentifyUser");

describe("useIdentifyUser", () => {
  beforeEach(() => {
    clearAdClickState();
    identify.mockClear();
    register.mockClear();
    reset.mockClear();
    getProperty.mockReset();
    usePostHog.mockReturnValue({
      identify,
      register,
      reset,
      get_property: getProperty,
    });
  });
  afterEach(clearAdClickState);

  it("identifies with userId as the distinct_id and email as a property", () => {
    renderHook(() => useIdentifyUser("user@example.com", "user-123"));

    expect(identify).toHaveBeenCalledWith("user-123", {
      email: "user@example.com",
      user_id: "user-123",
    });
  });

  it("keeps the click on a same-account refresh without resetting identity", () => {
    const click = captureAdClickProperties("?gclid=first");
    recordAdClickOwner("user-123", undefined);
    renderHook(() => useIdentifyUser("user@example.com", "user-123"));
    expect(reset).not.toHaveBeenCalled();
    expect(captureAdClickProperties("")).toEqual(click);
  });

  it("resets identification and discards the click before a different account", () => {
    captureAdClickProperties("?gclid=old");
    recordAdClickOwner("user-old", undefined);
    const callOrder: string[] = [];
    reset.mockImplementationOnce(() => callOrder.push("reset"));
    identify.mockImplementationOnce(() => callOrder.push("identify"));
    renderHook(() => useIdentifyUser("user@example.com", "user-123"));
    expect(callOrder).toEqual(["reset", "identify"]);
    expect(captureAdClickProperties("")).toEqual({});
  });

  it("does not identify when userId or email is missing", () => {
    renderHook(() => useIdentifyUser(null, null));

    expect(identify).not.toHaveBeenCalled();
  });

  it("does not identify on public booking routes", () => {
    window.history.pushState({}, "", "/meet/sentinel-host-slug");
    renderHook(() => useIdentifyUser("guest@example.test", "user-123"));

    expect(identify).not.toHaveBeenCalled();
    window.history.pushState({}, "", "/week");
  });

  it("flags internal team accounts for PostHog cohort filters", () => {
    renderHook(() =>
      useIdentifyUser("tyler@keepsoftwaresimple.com", "user-123"),
    );

    expect(register).toHaveBeenCalledWith({
      $internal_or_test_user: true,
      is_synthetic: true,
    });
  });

  it("flags server-marked synthetic accounts", () => {
    renderHook(() => useIdentifyUser("runner@example.com", "user-123", true));

    expect(identify).toHaveBeenCalledWith("user-123", {
      email: "runner@example.com",
      user_id: "user-123",
      is_synthetic: true,
    });
    expect(register).toHaveBeenCalledWith({
      $internal_or_test_user: true,
      is_synthetic: true,
    });
  });
});
