import { BaseError } from "@core/errors/errors.base";
import { Status } from "@core/errors/status.codes";
import { type ProviderKind } from "@core/types/sync/identity.contracts";
import { AuthError } from "@backend/common/errors/auth/auth.errors";
import {
  type SyncClientError,
  type SyncClientErrorKind,
} from "@backend/common/services/sync-service/sync-service.client";
import { type ErrorMetadata } from "@backend/common/types/error.types";
import { eventMutationError } from "@backend/event/event.error";

// The one place that decides which Sync failures are operational: our own
// backpressure or a Sync restart the caller retries through, versus a defect
// (a drifted internalAuthToken, a broken response contract, a query Sync
// rejects outright). Everything below branches on this rather than repeating
// the kind list.
const isOperationalKind = (kind: SyncClientErrorKind) =>
  kind === "timeout" || kind === "unavailable";

// The log level a caller should use for a failed Sync call, mirroring
// logLevelForError's operational-503 downgrade. Callers that answer their own
// errors (the event controller writes responses directly, so the global error
// handler never logs the exception) must choose the level themselves, and
// PostHogExceptionTransport only listens at `error` — so a defect logged at
// `warn` is never captured as an exception.
export function logLevelForSyncClientError(
  kind: SyncClientErrorKind,
): "warn" | "error" {
  return isOperationalKind(kind) ? "warn" : "error";
}

// Thrown only by throwSyncProxyFailure. Callers that answer their own errors
// check for it to keep the 502/503 instead of a generic 500.
export class SyncProxyFailure extends BaseError {
  constructor(cause: ErrorMetadata, result: string) {
    super(
      result,
      cause.description,
      cause.status,
      cause.isOperational,
      cause.code,
    );
  }
}

// Map a failed Sync HTTP call on a read/proxy route into a real HTTP status.
// Never Status.UNSURE (600). Timeout/unavailable → 503; other failures → 502.
// `detail` is the log-safe SyncClientError.detail (an invalidResponse's
// contract mismatch, or an unexpectedStatus's raw status): appended to the
// message so the error-tracking issue names which field broke the contract,
// or which status Sync answered with, instead of just that it broke. It
// carries field names, Zod issue codes, a content-type header, or a status
// code only — never a field value — so it is safe in the message the handler
// logs and returns.
export function throwSyncProxyFailure(
  kind: SyncClientErrorKind,
  userMessage: string,
  detail?: string,
): never {
  const message = detail ? `${userMessage}: ${detail}` : userMessage;
  if (isOperationalKind(kind)) {
    throw new SyncProxyFailure(AuthError.SyncConnectionUnavailable, message);
  }
  throw new SyncProxyFailure(
    {
      description: "Sync service returned an unexpected failure",
      status: Status.BAD_GATEWAY,
      isOperational: true,
      code: "SYNC_PROXY_FAILURE",
    },
    message,
  );
}

// Map a failed Sync command submit. Never GenericError.NotSure / HTTP 600.
// Timeout/unavailable are our own backpressure rather than a provider verdict,
// so they mirror the read path's 503 instead of surfacing as a 502 (the two
// paths disagreed until 2026-08-23, which made a Sync throttle look like a bad
// gateway in the logs). Both stay retryable: Sync may already have applied the
// write, so a caller MUST retry with the SAME idempotency key. The error
// rides along so the event controller logs its status and correlation id,
// which tie this failure to the Sync log line that caused it.
export function throwSyncCommandSubmitFailure(
  error: SyncClientError,
  provider?: ProviderKind,
): never {
  if (isOperationalKind(error.kind)) {
    throw eventMutationError(
      "SYNC_UNAVAILABLE",
      `Sync command ${error.kind}; the mutation may already be applied`,
      error,
      provider,
    );
  }
  throw eventMutationError(
    "PROVIDER_FAILURE",
    `Failed to submit command to sync (${error.kind})`,
    error,
  );
}
