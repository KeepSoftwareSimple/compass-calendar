import { Status } from "@core/errors/status.codes";
import {
  ApiErrorResponseSchema,
  GoogleConnectErrorResponseSchema,
} from "@core/types/auth.types";
import { mockModuleForFile } from "@web/__tests__/utils/mock-module.test.util";
import { session } from "@web/auth/compass/session/Session";
import { markUserAsAuthenticated } from "@web/auth/compass/state/auth.state.util";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import * as errorToast from "@web/common/utils/toast/error-toast.util";
import * as realRouters from "@web/routers";
import {
  type ApiError,
  type ApiRequestConfig,
  type ApiResponse,
} from "../api.types";
import {
  createApiError as buildApiError,
  clearAuthDeepLinkHold,
  getApiErrorCode,
  getApiErrorMessage,
  getErrorStatus,
  handleErrorResponse,
  isSessionLevelError,
  parseApiError,
  parseGoogleConnectError,
  resumeAuthDeepLinkHold,
  shouldShowContextualLoadError,
} from "./api.util";
import { describe, expect, it, mock, spyOn } from "bun:test";

const mockNavigate = mock((_options: { to: string }) => Promise.resolve());
mockModuleForFile("@web/routers", realRouters, {
  router: {
    navigate: mockNavigate,
    state: { location: { search: {} } },
  },
});

const createApiError = (
  response: { data?: unknown; status?: number } | null,
  config: ApiRequestConfig = {},
): ApiError =>
  Object.assign(new Error("Request failed"), {
    config,
    response: response
      ? ({
          config,
          data: response.data,
          headers: new Headers(),
          status: response.status ?? 400,
          statusText: "Error",
        } as ApiResponse<unknown>)
      : undefined,
  });

describe("createApiError", () => {
  it("includes method, url, and trailing status for failed responses", () => {
    const config = { method: "get", url: "/event?kind=timed" };
    const response = {
      config,
      data: {},
      headers: new Headers(),
      status: 500,
      statusText: "Internal Server Error",
    } satisfies ApiResponse<unknown>;

    const error = buildApiError(config, response);

    expect(error.name).toBe("ApiError");
    expect(error.message).toBe(
      "Request failed for GET /event?kind=timed with status 500",
    );
    expect(error.message.slice(-3)).toBe("500");
    expect(error.config).toBe(config);
    expect(error.response).toBe(response);
  });

  it("includes method and url when there is no response", () => {
    const config = { method: "DELETE", url: "/event/abc" };
    const error = buildApiError(config);

    expect(error.message).toBe("Request failed for DELETE /event/abc");
    expect(error.response).toBeUndefined();
  });
});

describe("getErrorStatus", () => {
  it("reads the structured ApiError response status", () => {
    const error = createApiError({ status: Status.UNAUTHORIZED });
    expect(getErrorStatus(error)).toBe(Status.UNAUTHORIZED);
  });

  it("falls back to trailing message digits when there is no response", () => {
    const error = new Error("Request failed with status 500");
    expect(getErrorStatus(error)).toBe(500);
  });

  it("returns undefined for unrelated values", () => {
    expect(getErrorStatus(undefined)).toBeUndefined();
    expect(getErrorStatus("nope")).toBeUndefined();
    expect(getErrorStatus(new Error("no status here"))).toBeUndefined();
  });
});

describe("isSessionLevelError", () => {
  it.each([Status.UNAUTHORIZED, Status.GONE])(
    "is true for session status %s",
    (status) => {
      expect(isSessionLevelError(createApiError({ status }))).toBe(true);
    },
  );

  it("is false for other HTTP failures", () => {
    expect(
      isSessionLevelError(createApiError({ status: Status.INTERNAL_SERVER })),
    ).toBe(false);
    expect(
      isSessionLevelError(createApiError({ status: Status.NOT_FOUND })),
    ).toBe(false);
  });
});

describe("shouldShowContextualLoadError", () => {
  it("keeps data on screen instead of blanking it when a refresh fails", () => {
    expect(
      shouldShowContextualLoadError(
        true,
        createApiError({ status: Status.INTERNAL_SERVER }),
        true,
      ),
    ).toBe(false);
  });

  it("shows local Retry UI for ordinary load failures", () => {
    expect(
      shouldShowContextualLoadError(
        true,
        createApiError({ status: Status.INTERNAL_SERVER }),
      ),
    ).toBe(true);
  });

  it("hides local Retry UI when session recovery already owns the toast", () => {
    expect(
      shouldShowContextualLoadError(
        true,
        createApiError({ status: Status.UNAUTHORIZED }),
      ),
    ).toBe(false);
    expect(
      shouldShowContextualLoadError(
        true,
        createApiError({ status: Status.GONE }),
      ),
    ).toBe(false);
  });

  it("is false when the query is not in error", () => {
    expect(
      shouldShowContextualLoadError(
        false,
        createApiError({ status: Status.UNAUTHORIZED }),
      ),
    ).toBe(false);
  });
});

describe("getApiErrorMessage", () => {
  it("returns the error string from a JSON body", () => {
    const error = createApiError({
      data: { error: "Couldn't start billing. Please try again in a moment." },
    });
    expect(getApiErrorMessage(error)).toBe(
      "Couldn't start billing. Please try again in a moment.",
    );
  });

  it("returns undefined when the body has no error string", () => {
    expect(
      getApiErrorMessage(createApiError({ data: { code: "X" } })),
    ).toBeUndefined();
    expect(getApiErrorMessage(new Error("nope"))).toBeUndefined();
  });

  it("returns the message string from a { code, message } envelope", () => {
    const error = createApiError({
      data: {
        code: "BLOCKING_CALENDAR_INVALID",
        message: "Calendar is not readable",
      },
    });
    expect(getApiErrorMessage(error)).toBe("Calendar is not readable");
  });

  it("prefers data.error over data.message when both exist", () => {
    const error = createApiError({
      data: { error: "Billing copy", message: "Ignored envelope" },
    });
    expect(getApiErrorMessage(error)).toBe("Billing copy");
  });
});

describe("getApiErrorCode", () => {
  it("returns the code when response.data has a string code property", () => {
    const error = createApiError({ data: { code: "CONNECTION_REVOKED" } });
    expect(getApiErrorCode(error)).toBe("CONNECTION_REVOKED");
  });

  it("returns the code for arbitrary error codes", () => {
    const error = createApiError({ data: { code: "FULL_SYNC_REQUIRED" } });
    expect(getApiErrorCode(error)).toBe("FULL_SYNC_REQUIRED");
  });

  it("returns undefined when error has no response", () => {
    const error = createApiError(null);
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when response has no data", () => {
    const error = createApiError({ data: undefined });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when data is not an object", () => {
    const error = createApiError({ data: "string body" });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when data is an array", () => {
    const error = createApiError({ data: [] });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when data has no code property", () => {
    const error = createApiError({
      data: { message: "Something went wrong" },
    });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when code is not a string", () => {
    const error = createApiError({ data: { code: 404 } });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("returns undefined when code is null", () => {
    const error = createApiError({ data: { code: null } });
    expect(getApiErrorCode(error)).toBeUndefined();
  });

  it("preserves message when data has both code and message", () => {
    const error = createApiError({
      data: { code: "CONNECTION_REVOKED", message: "Google access revoked." },
    });
    expect(getApiErrorCode(error)).toBe("CONNECTION_REVOKED");
  });
});

describe("parseApiError", () => {
  it("parses errors against a provided schema", () => {
    const error = createApiError({
      data: {
        code: "ANY_ERROR",
        message: "Something went wrong",
      },
    });

    expect(parseApiError(error, ApiErrorResponseSchema)).toEqual({
      code: "ANY_ERROR",
      message: "Something went wrong",
    });
  });

  it("returns undefined when the payload does not match the schema", () => {
    const error = createApiError({
      data: { code: 404, message: "Something went wrong" },
    });

    expect(parseApiError(error, ApiErrorResponseSchema)).toBeUndefined();
  });
});

describe("parseGoogleConnectError", () => {
  it("parses typed Google connect errors", () => {
    const error = createApiError({
      data: {
        code: "GOOGLE_ACCOUNT_ALREADY_CONNECTED",
        message: "Google account is already connected",
      },
    });

    expect(parseGoogleConnectError(error)).toEqual({
      code: "GOOGLE_ACCOUNT_ALREADY_CONNECTED",
      message: "Google account is already connected",
    });
  });

  it("parses Google not configured connect errors", () => {
    const error = createApiError({
      data: {
        code: "GOOGLE_NOT_CONFIGURED",
        message: "Google is not configured for this Compass instance",
      },
    });

    expect(parseGoogleConnectError(error)).toEqual({
      code: "GOOGLE_NOT_CONFIGURED",
      message: "Google is not configured for this Compass instance",
    });
  });

  it("returns undefined for non-Google-connect error codes", () => {
    const error = createApiError({
      data: {
        code: "ANY_ERROR",
        message: "Something went wrong",
      },
    });

    expect(parseGoogleConnectError(error)).toBeUndefined();
    expect(
      parseApiError(error, GoogleConnectErrorResponseSchema),
    ).toBeUndefined();
  });
});

describe("handleErrorResponse", () => {
  it.each([Status.UNAUTHORIZED, Status.GONE])(
    "delegates connection revocation for status %s and rethrows the API error",
    async (status) => {
      const onGoogleRevoked = mock();
      const error = createApiError(
        {
          data: { code: "CONNECTION_REVOKED" },
          status,
        },
        { body: { calendarId: "cal-456" } },
      );

      await expect(
        handleErrorResponse(error, { onGoogleRevoked }),
      ).rejects.toBe(error);

      expect(onGoogleRevoked).toHaveBeenCalledWith({ calendarId: "cal-456" });
    },
  );

  it("does not delegate unrelated API errors", async () => {
    const onGoogleRevoked = mock();
    const error = createApiError(
      { data: { code: "SOMETHING_ELSE" }, status: Status.GONE },
      { url: "/signinup" },
    );

    await expect(handleErrorResponse(error, { onGoogleRevoked })).rejects.toBe(
      error,
    );

    expect(onGoogleRevoked).not.toHaveBeenCalled();
  });

  it("fails clearly when the calendar revocation handler is not configured", async () => {
    const error = createApiError({
      data: { code: "CONNECTION_REVOKED" },
      status: Status.UNAUTHORIZED,
    });

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toThrow("Calendar revocation handler is not configured");
  });

  it("does not sign the user out on a 404 from a data endpoint", async () => {
    window.history.pushState({}, "", "/day");
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.NOT_FOUND },
      { url: "/event" },
    );

    // A missing resource (e.g. syncing an event onto a not-yet-provisioned
    // calendar) rethrows for the caller to handle - it must not eject the user.
    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).not.toHaveBeenCalled();
    signOutSpy.mockRestore();
  });

  it("does not treat a 401 as sign-out for a first-time visitor", async () => {
    window.history.pushState({}, "", "/week");
    window.localStorage.removeItem(STORAGE_KEYS.AUTH);
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).not.toHaveBeenCalled();
    signOutSpy.mockRestore();
  });

  it("still signs the user out on an unauthorized data-endpoint response", async () => {
    window.history.pushState({}, "", "/week");
    markUserAsAuthenticated("person@example.com");
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    signOutSpy.mockRestore();
  });

  it("opens the login modal in place, with no signed-out toast, on an unauthorized response (#5033)", async () => {
    // Notices are hidden while the auth modal is open, so a toast raised here
    // would queue and surface after the user signs back in.
    window.history.pushState({}, "", "/week");
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const showErrorToast = spyOn(errorToast, "showErrorToast").mockReturnValue(
      "toast-id",
    );
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(showErrorToast).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [options] = mockNavigate.mock.calls[0] as unknown as [
      {
        to: string;
        search: (prev: Record<string, unknown>) => Record<string, unknown>;
      },
    ];
    expect(options.to).toBe(".");
    expect(options.search({ date: "2026-07-31" })).toEqual({
      date: "2026-07-31",
      auth: "login",
    });
    showErrorToast.mockRestore();
    signOutSpy.mockRestore();
  });

  it("opens the login modal in place on /day without a document navigation", async () => {
    window.history.pushState({}, "", "/day/2026-07-31");
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [options] = mockNavigate.mock.calls[0] as unknown as [
      {
        to: string;
        search: (prev: Record<string, unknown>) => Record<string, unknown>;
      },
    ];
    expect(options.to).toBe(".");
    expect(options.search({ date: "2026-07-31" })).toEqual({
      date: "2026-07-31",
      auth: "login",
    });
    signOutSpy.mockRestore();
    window.history.pushState({}, "", "/week");
  });

  it("leaves a non-calendar route through the router, not a document navigation", async () => {
    window.history.pushState({}, "", "/shortcuts");
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/week",
      search: { auth: "login" },
    });
    signOutSpy.mockRestore();
    window.history.pushState({}, "", "/week");
  });

  it("keeps a password-reset deep link on /day when session refresh returns 401", async () => {
    window.history.pushState(
      {},
      "",
      "/day/2026-12-16?auth=reset&token=reset-token",
    );
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    signOutSpy.mockRestore();
    window.history.pushState({}, "", "/week");
  });

  it("does not re-hold a dismissed reset link while close navigation is still in flight", async () => {
    window.history.pushState(
      {},
      "",
      "/day/2026-12-16?auth=reset&token=reset-token",
    );
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);
    expect(signOutSpy).not.toHaveBeenCalled();

    clearAuthDeepLinkHold();
    mockNavigate.mockClear();

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [options] = mockNavigate.mock.calls[0] as unknown as [
      {
        to: string;
        search: (prev: Record<string, unknown>) => Record<string, unknown>;
      },
    ];
    expect(options.to).toBe(".");
    expect(options.search({ auth: "reset", token: "reset-token" })).toEqual({
      auth: "login",
      token: "reset-token",
    });
    signOutSpy.mockRestore();
    resumeAuthDeepLinkHold();
    window.history.pushState({}, "", "/week");
  });

  it("opens the login modal after dismiss when the reset link is no longer active", async () => {
    window.history.pushState({}, "", "/day/2026-12-15");
    markUserAsAuthenticated("person@example.com");
    mockNavigate.mockClear();
    const signOutSpy = spyOn(session, "signOut").mockResolvedValue(undefined);
    const error = createApiError(
      { status: Status.UNAUTHORIZED },
      { url: "/event" },
    );

    await expect(
      handleErrorResponse(error, { onGoogleRevoked: undefined }),
    ).rejects.toBe(error);

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [options] = mockNavigate.mock.calls[0] as unknown as [
      {
        to: string;
        search: (prev: Record<string, unknown>) => Record<string, unknown>;
      },
    ];
    expect(options.to).toBe(".");
    expect(options.search({ date: "2026-12-15" })).toEqual({
      date: "2026-12-15",
      auth: "login",
    });
    signOutSpy.mockRestore();
    window.history.pushState({}, "", "/week");
  });
});
