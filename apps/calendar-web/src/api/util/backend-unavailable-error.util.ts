import { Status } from "@core/errors/status.codes";
import { EventMutationErrorSchema } from "@core/types/event-command.contracts";
import { type ApiError } from "../api.types";

/**
 * Statuses a proxy returns when it cannot reach the backend, or cannot get a
 * timely answer from it. A 500 is excluded on purpose: the backend answered,
 * so it is up and the failure belongs to the individual request.
 */
const BACKEND_DOWN_STATUSES: number[] = [
  Status.BAD_GATEWAY,
  Status.SERVICE_UNAVAILABLE,
  Status.GATEWAY_TIMEOUT,
];

/**
 * The backend answers PROVIDER_FAILURE with a 502 (event.error.ts), so a
 * gateway status alone doesn't mean it's unreachable. A body in the mutation
 * error shape can only have come from the backend itself - a proxy that
 * couldn't reach it has no way to write one - which puts it under the same
 * rule as the 500 above: it answered, so the failure is this request's.
 */
function isBackendAuthoredError(data: unknown): boolean {
  return EventMutationErrorSchema.safeParse(data).success;
}

/**
 * Chromium: "Failed to fetch". Firefox: "NetworkError when attempting to
 * fetch resource." Both mean the browser never got an HTTP response.
 */
export function isTransientBrowserNetworkMessage(message: string): boolean {
  return (
    message === "Failed to fetch" ||
    message === "NetworkError when attempting to fetch resource."
  );
}

export function isBackendUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  // Cancelled range reads must not look like a down backend: wrapping them
  // as ApiError used to retry the obsolete request and surface recovery UI.
  if (error.name === "AbortError") {
    return false;
  }

  if (error.name === "ApiError") {
    const apiError = error as ApiError;
    if (apiError.config?.signal?.aborted) return false;
    // Read the status off the response rather than the message: `createApiError`
    // bakes the status into the message text, and string-matching that is what
    // previously let real 502s through as ordinary request failures.
    const response = (error as ApiError).response;
    // No response at all means the request never reached the backend.
    if (response === undefined) return true;
    if (!BACKEND_DOWN_STATUSES.includes(response.status)) return false;

    return !isBackendAuthoredError(response.data);
  }

  return isTransientBrowserNetworkMessage(error.message);
}

/**
 * True when the backend itself says a read can be tried again: a 502 or 503
 * whose body carries `retryable: true`. A deploy restarts the sync service for
 * about ten seconds, and the backend answers reads in that window with
 * PROVIDER_FAILURE / SYNC_UNAVAILABLE marked retryable, which
 * {@link isBackendUnavailableError} deliberately treats as the request's own
 * failure.
 */
function isBackendRetryableError(error: unknown): boolean {
  if (!(error instanceof Error) || error.name !== "ApiError") return false;
  const apiError = error as ApiError;
  if (apiError.config?.signal?.aborted) return false;
  const response = apiError.response;
  if (response === undefined) return false;
  if (!BACKEND_DOWN_STATUSES.includes(response.status)) return false;
  const data = response.data as { retryable?: unknown } | null | undefined;
  return data?.retryable === true;
}

/**
 * Reads the calendar can't show anything without (events, the calendar list)
 * retry through a backend or sync restart instead of showing an empty week.
 */
export function isRetryableReadError(error: unknown): boolean {
  return isBackendUnavailableError(error) || isBackendRetryableError(error);
}

/**
 * Five retries at 1s, 2s, 4s, 4s, 4s: about 15 seconds, longer than the
 * ~11 seconds a deploy keeps the sync service down.
 */
export const READ_RETRY_ATTEMPTS = 5;
export const readRetryDelay = (attemptIndex: number) =>
  Math.min(1000 * 2 ** attemptIndex, 4000);
