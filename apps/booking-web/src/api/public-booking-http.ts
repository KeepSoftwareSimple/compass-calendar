import { ENV_WEB } from "@web/common/constants/env.constants";

type ApiError = Error & {
  response?: { status?: number };
};

const getRequestUrl = (url: string): string => {
  if (/^https?:\/\//.test(url)) {
    return url;
  }
  return `${ENV_WEB.API_BASEURL.replace(/\/$/, "")}/${url.replace(/^\//, "")}`;
};

const createApiError = (
  method: string,
  url: string,
  status?: number,
): ApiError => {
  const target = [method.toUpperCase(), url].filter(Boolean).join(" ");
  const statusSuffix = status ? ` with status ${status}` : "";
  const error = new Error(
    `Request failed for ${target}${statusSuffix}`,
  ) as ApiError;
  error.name = "ApiError";
  if (status !== undefined) {
    error.response = { status };
  }
  return error;
};

export const getErrorStatus = (error: unknown): number | undefined => {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as ApiError).response?.status === "number"
  ) {
    return (error as ApiError).response?.status;
  }
  if (error instanceof Error) {
    const parsed = Number.parseInt(error.message.slice(-3), 10);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
};

// Read attempts are bounded so a stalled provider or proxy cannot leave the
// guest's picker loading indefinitely. The two existing retry attempts mean
// a continuously stalled read reaches the recovery UI in about 26 seconds.
export const PUBLIC_BOOKING_READ_TIMEOUT_MS = 8_000;

// Keep the deadline clock local; focused tests can shorten it without
// replacing the application's other timers.
export const bookingReadTimer = {
  schedule: (callback: () => void, wait: number) => setTimeout(callback, wait),
};

async function withReadDeadline<T>(
  read: (signal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const timeout = bookingReadTimer.schedule(
    () =>
      controller.abort(
        new DOMException("Booking read timed out", "TimeoutError"),
      ),
    PUBLIC_BOOKING_READ_TIMEOUT_MS,
  );
  const abort = () => controller.abort(callerSignal?.reason);
  callerSignal?.addEventListener("abort", abort, { once: true });
  if (callerSignal?.aborted) abort();
  let rejectAbort!: (reason: unknown) => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const rejectRead = () => rejectAbort(controller.signal.reason);
  controller.signal.addEventListener("abort", rejectRead, { once: true });
  try {
    if (controller.signal.aborted) throw controller.signal.reason;
    // Cover both fetch and the response body. The abort also cancels the
    // underlying browser request; the race bounds adapters that resolve
    // fetch before propagating cancellation to their body stream.
    return await Promise.race([read(controller.signal), aborted]);
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener("abort", abort);
    controller.signal.removeEventListener("abort", rejectRead);
  }
}

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return method === "GET"
    ? withReadDeadline(
        (readSignal) => performRequest<T>(method, url, body, readSignal),
        signal,
      )
    : performRequest<T>(method, url, body, signal);
}

async function performRequest<T>(
  method: string,
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(getRequestUrl(url), {
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    method,
    signal,
  });

  // Check the status before parsing: a proxy's 502 during a deploy answers
  // with an HTML page, and parsing it first threw a SyntaxError with no
  // status, so the retry policy could not tell it was worth retrying.
  if (!response.ok) {
    throw createApiError(method, url, response.status);
  }

  const text = await response.text();
  return (text.length > 0 ? JSON.parse(text) : undefined) as T;
}

/**
 * GETs started at boot, before React and the page's chunks have loaded, keyed
 * by request URL. The first matching `get` takes the response instead of
 * asking again, so a guest's page meta and first month of times are on their
 * way while the app is still starting. Kept on globalThis because
 * booking-web's code splitting can instantiate this module more than once.
 */
declare global {
  var __compassBookingPrefetch: Map<string, PrefetchedBookingRead> | undefined;
}

type PrefetchedBookingRead = {
  startedAt: number;
  response: Promise<unknown>;
  controller: AbortController;
};

/** A boot fetch older than this is dropped rather than served. */
export const PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS = 10_000;

const prefetchedRequests = () => {
  globalThis.__compassBookingPrefetch ??= new Map();
  return globalThis.__compassBookingPrefetch;
};

const takePrefetched = (url: string): PrefetchedBookingRead | undefined => {
  const store = globalThis.__compassBookingPrefetch;
  const key = getRequestUrl(url);
  const entry = store?.get(key);
  if (!entry) return undefined;
  store?.delete(key);
  if (Date.now() - entry.startedAt > PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS) {
    return undefined;
  }
  return entry;
};

function consumePrefetched(
  entry: PrefetchedBookingRead,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!signal) return entry.response;
  const abort = () => entry.controller.abort(signal.reason);
  if (signal.aborted) {
    abort();
    return Promise.reject(signal.reason);
  }
  signal.addEventListener("abort", abort, { once: true });
  return entry.response.finally(() =>
    signal.removeEventListener("abort", abort),
  );
}

export const publicBookingHttp = {
  get<T>(url: string, signal?: AbortSignal) {
    const prefetched = takePrefetched(url);
    if (prefetched) return consumePrefetched(prefetched, signal) as Promise<T>;
    return request<T>("GET", url, undefined, signal);
  },
  /** Start a GET now for the next `get` of the same URL to take. */
  prefetch(url: string) {
    const controller = new AbortController();
    const response = request<unknown>("GET", url, undefined, controller.signal);
    // Nobody may ever take it (the guest left, or the URL changed). A failure
    // then stays quiet here; a taker still sees the rejection.
    response.catch(() => {});
    prefetchedRequests().set(getRequestUrl(url), {
      startedAt: Date.now(),
      response,
      controller,
    });
  },
  patch<T>(url: string, body: unknown) {
    return request<T>("PATCH", url, body);
  },
  post<T>(url: string, body?: unknown) {
    return request<T>("POST", url, body);
  },
};
