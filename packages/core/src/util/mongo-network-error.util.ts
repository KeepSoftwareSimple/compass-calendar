// MongoDB driver / Node DNS failures that usually clear themselves after a
// brief Atlas/network blip. Matching is name + message based so core stays
// free of a hard mongodb runtime dependency.
//
// Do NOT name-match MongoServerSelectionError alone: the driver also uses it
// for durable topology/auth/allowlist failures. Those still surface when their
// cause/message is a network blip (walked below).

const TRANSIENT_MONGO_ERROR_NAMES = new Set([
  "MongoNetworkError",
  "MongoNetworkTimeoutError",
  "MongoPoolClearedError",
  "PoolClearedOnNetworkError",
  // Thrown by the connection pool's wait queue when checkout can't get a
  // connection in time under load, not when the server is actually down.
  "MongoWaitQueueTimeoutError",
]);

const TRANSIENT_MONGO_MESSAGE_PATTERNS = [
  /getaddrinfo\s+(ESERVFAIL|ENOTFOUND|EAI_AGAIN)/i,
  /\b(ECONNRESET|ETIMEDOUT|ECONNREFUSED)\b/i,
  /server monitor timeout/i,
  /no connection available/i,
  /pool.*cleared/i,
  // Driver: "connection 15 to 35.193.60.195:27017 closed" — match even when
  // the MongoNetworkError name is stripped by wrapping/serialization.
  /connection \d+ to \S+ closed/i,
  // Driver: "connection <monitor> to 34.56.108.77:27017 timed out" from the
  // server monitor heartbeat. The host varies per Atlas node.
  /connection (\d+|<monitor>) to \S+ timed out/i,
  // Driver: MongoNetworkTimeoutError "Socket 'secureConnect' timed out after
  // 30006ms (connectTimeoutMS: 30000)" when a new connection cannot connect.
  /socket '\w+' timed out/i,
  // Connection pool checkout timeout under CSOT: MongoOperationTimeoutError
  // wraps "Timed out during connection checkout" around a
  // MongoWaitQueueTimeoutError cause of "Timed out while checking out a
  // connection from connection pool" — match both wrapping and unwrapped.
  /timed out .*(checking out a connection|connection checkout)/i,
  // Driver: MongoOperationTimeoutError "Timed out during socket read (Xms)"
  // from Connection#readMany when a tightly-bounded op (e.g. the health
  // check's ping) hits its timeoutMS mid-read on a slow/blipping socket.
  /timed out during socket read/i,
  // Driver: MongoOperationTimeoutError thrown before a command is sent when
  // the monitor's measured round trip exceeds the op's remaining timeoutMS,
  // i.e. a slow network, not a durable server failure.
  /server roundtrip time is greater than the time remaining/i,
  // Server code 290: a transaction outlived transactionLifetimeLimitSeconds
  // (Atlas default 60s), usually under load. The job retries from scratch.
  /transaction exceeded the configured 'transactionLifetimeLimitSeconds'/i,
  // Server code 11601 (Interrupted): the bare "operation was interrupted"
  // reply during an Atlas primary stepdown/failover. Anchored so it only
  // matches the server's own message, not a wrapper or a longer variant.
  /^operation was interrupted$/i,
];

// Server codes that clear on their own: 290 (transaction lifetime exceeded)
// and 11601 (Interrupted, during a failover).
const TRANSIENT_MONGO_SERVER_CODES = new Set<unknown>([290, 11601]);
const TRANSIENT_TRANSACTION_LABEL = "TransientTransactionError";

type MongoNetworkLogger = {
  error: (message: string, meta?: unknown) => void;
  warn: (message: string, meta?: unknown) => void;
};

/** Transient Atlas/network blips stay at warn so they do not open a PostHog
 * exception alert (error-level only). Durable failures still page. `meta`
 * lets a caller log a redacted form while `error` is still classified. */
export function logMongoNetworkError(
  logger: MongoNetworkLogger,
  message: string,
  error: unknown,
  meta: unknown = error,
): void {
  if (isTransientMongoNetworkError(error)) {
    logger.warn(message, meta);
    return;
  }
  logger.error(message, meta);
}

export function isTransientMongoNetworkError(error: unknown): boolean {
  let current: unknown = error;
  const seen = new WeakSet<object>();

  while (current instanceof Error) {
    if (seen.has(current)) break;
    seen.add(current);

    if (TRANSIENT_MONGO_ERROR_NAMES.has(current.name)) return true;
    const { code, errorLabels } = current as {
      code?: unknown;
      errorLabels?: unknown;
    };
    if (TRANSIENT_MONGO_SERVER_CODES.has(code)) return true;
    if (
      Array.isArray(errorLabels) &&
      errorLabels.includes(TRANSIENT_TRANSACTION_LABEL)
    ) {
      return true;
    }
    const message = current.message;
    if (
      message.length > 0 &&
      TRANSIENT_MONGO_MESSAGE_PATTERNS.some((pattern) => pattern.test(message))
    ) {
      return true;
    }

    current = current.cause;
  }

  return false;
}

export async function withTransientMongoRetry<T>(
  operation: () => Promise<T>,
  options: {
    attempts?: number;
    delayMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<T> {
  const attempts = options.attempts ?? 3;
  const delayMs = options.delayMs ?? 250;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await operation();
    } catch (error) {
      if (attempt >= attempts || !isTransientMongoNetworkError(error)) {
        throw error;
      }
      await sleep(delayMs * attempt);
    }
  }
}
