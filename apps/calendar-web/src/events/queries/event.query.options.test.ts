import dayjs from "@core/util/date/dayjs";
import { createMockCalendar } from "@web/__tests__/utils/factories/calendar.factory";
import { type ApiError } from "@web/api/api.types";
import { createCompassQueryClient } from "@web/api/query-client";
import {
  readAuthenticated,
  resetAuthSessionStoreForTests,
  setAuthSessionAuthenticated,
} from "@web/auth/compass/session/auth-session.store";
import { calendarQueryKeys } from "@web/calendars/calendar.query";
import { toUTCOffset } from "@web/common/utils/datetime/web.date.util";
import {
  prefetchRangeEvents,
  weekEventsQueryOptions,
  weekEventsViewQueryOptions,
} from "./event.query.options";
import { beforeEach, describe, expect, it, spyOn } from "bun:test";

const options = weekEventsQueryOptions({
  source: "remote",
  startDate: "2026-08-16T00:00:00.000Z",
  endDate: "2026-08-23T00:00:00.000Z",
});

const shouldRetry = options.retry as (
  failureCount: number,
  error: unknown,
) => boolean;

describe("event query retry policy", () => {
  it("retries short backend availability failures", () => {
    const error = new Error("Request failed") as ApiError;
    error.name = "ApiError";

    expect(shouldRetry(0, error)).toBe(true);
    expect(shouldRetry(4, error)).toBe(true);
    expect(shouldRetry(5, error)).toBe(false);
  });

  it("retries while the backend says the sync service is restarting", () => {
    const error = new Error("Request failed with status 502") as ApiError;
    error.name = "ApiError";
    error.response = {
      status: 502,
      data: {
        code: "PROVIDER_FAILURE",
        message: "Couldn't reach your calendar.",
        retryable: true,
      },
    } as ApiError["response"];

    expect(shouldRetry(0, error)).toBe(true);
  });

  it("does not retry request-specific failures", () => {
    expect(shouldRetry(0, new Error("Invalid event range"))).toBe(false);
  });

  it("does not retry an aborted range read", () => {
    const error = new Error("The operation was aborted");
    error.name = "AbortError";
    expect(shouldRetry(0, error)).toBe(false);
  });
});

describe("prefetchRangeEvents", () => {
  beforeEach(() => {
    resetAuthSessionStoreForTests();
  });

  it("does not start a remote prefetch until the session store is authenticated", () => {
    const client = createCompassQueryClient();
    client.setQueryData(calendarQueryKeys.all, [createMockCalendar()]);
    const prefetch = spyOn(client, "prefetchQuery");

    prefetchRangeEvents(client, "remote", false, () =>
      weekEventsQueryOptions({
        source: "remote",
        startDate: "2026-04-25T00:00:00.000Z",
        endDate: "2026-06-08T00:00:00.000Z",
      }),
    );
    expect(prefetch).not.toHaveBeenCalled();
    expect(readAuthenticated()).toBe(false);

    setAuthSessionAuthenticated(true);
    prefetchRangeEvents(client, "remote", false, () =>
      weekEventsQueryOptions({
        source: "remote",
        startDate: "2026-04-25T00:00:00.000Z",
        endDate: "2026-06-08T00:00:00.000Z",
      }),
    );
    expect(prefetch).toHaveBeenCalled();
  });
});

describe("weekEventsViewQueryOptions", () => {
  it("matches weekEventsQueryOptions for the same UTC-offset bounds", () => {
    const startOfView = dayjs.utc("2026-08-16T00:00:00.000Z");
    const endOfView = dayjs.utc("2026-08-23T00:00:00.000Z");

    expect(
      weekEventsViewQueryOptions({
        startOfView,
        endOfView,
        source: "remote",
      }).queryKey,
    ).toEqual(
      weekEventsQueryOptions({
        source: "remote",
        startDate: toUTCOffset(startOfView),
        endDate: toUTCOffset(endOfView),
      }).queryKey,
    );
  });
});
