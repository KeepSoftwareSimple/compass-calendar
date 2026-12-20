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

async function request<T>(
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
  var __compassBookingPrefetch:
    | Map<string, { startedAt: number; response: Promise<unknown> }>
    | undefined;
}

/** A boot fetch older than this is dropped rather than served. */
export const PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS = 10_000;

const prefetchedRequests = () => {
  globalThis.__compassBookingPrefetch ??= new Map();
  return globalThis.__compassBookingPrefetch;
};

const takePrefetched = (url: string): Promise<unknown> | undefined => {
  const store = globalThis.__compassBookingPrefetch;
  const key = getRequestUrl(url);
  const entry = store?.get(key);
  if (!entry) return undefined;
  store?.delete(key);
  if (Date.now() - entry.startedAt > PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS) {
    return undefined;
  }
  return entry.response;
};

export const publicBookingHttp = {
  get<T>(url: string, signal?: AbortSignal) {
    const prefetched = takePrefetched(url);
    if (prefetched) return prefetched as Promise<T>;
    return request<T>("GET", url, undefined, signal);
  },
  /** Start a GET now for the next `get` of the same URL to take. */
  prefetch(url: string) {
    const response = request<unknown>("GET", url);
    // Nobody may ever take it (the guest left, or the URL changed). A failure
    // then stays quiet here; a taker still sees the rejection.
    response.catch(() => {});
    prefetchedRequests().set(getRequestUrl(url), {
      startedAt: Date.now(),
      response,
    });
  },
  patch<T>(url: string, body: unknown) {
    return request<T>("PATCH", url, body);
  },
  post<T>(url: string, body?: unknown) {
    return request<T>("POST", url, body);
  },
};
