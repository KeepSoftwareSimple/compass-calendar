import {
  isTransientMongoNetworkError,
  logMongoNetworkError,
  withTransientMongoRetry,
} from "./mongo-network-error.util";
import { describe, expect, it, mock } from "bun:test";

function namedError(name: string, message: string, cause?: Error): Error {
  const error = new Error(message, cause ? { cause } : undefined);
  error.name = name;
  return error;
}

describe("isTransientMongoNetworkError", () => {
  it("matches Mongo driver network and pool-cleared error names", () => {
    expect(
      isTransientMongoNetworkError(
        namedError(
          "PoolClearedOnNetworkError",
          "Connection to host:27017 interrupted due to server monitor timeout",
        ),
      ),
    ).toBe(true);
    expect(
      isTransientMongoNetworkError(
        namedError("MongoNetworkError", "getaddrinfo ESERVFAIL"),
      ),
    ).toBe(true);
  });

  it("matches DNS and socket blip messages even without a driver name", () => {
    expect(
      isTransientMongoNetworkError(new Error("getaddrinfo ESERVFAIL foo")),
    ).toBe(true);
    expect(isTransientMongoNetworkError(new Error("read ECONNRESET"))).toBe(
      true,
    );
    expect(
      isTransientMongoNetworkError(
        new Error("connection 15 to 35.193.60.195:27017 closed"),
      ),
    ).toBe(true);
  });

  it("matches a named MongoNetworkError for a closed pooled connection", () => {
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoNetworkError",
          "connection 15 to 35.193.60.195:27017 closed",
        ),
      ),
    ).toBe(true);
  });

  it("matches server selection only when the cause/message is a network blip", () => {
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoServerSelectionError",
          "Server selection timed out after 30000 ms",
          namedError("MongoNetworkError", "getaddrinfo ESERVFAIL"),
        ),
      ),
    ).toBe(true);

    // Durable selection failures (allowlist / no primary / etc.) must still page.
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoServerSelectionError",
          "Server selection timed out after 30000 ms",
        ),
      ),
    ).toBe(false);
    expect(
      isTransientMongoNetworkError(
        namedError("MongoServerSelectionError", "connection timed out"),
      ),
    ).toBe(false);
  });

  it("matches a connection pool checkout timeout under CSOT", () => {
    // MongoOperationTimeoutError wrapping a MongoWaitQueueTimeoutError, as
    // thrown by ConnectionPool#checkOut when the wait queue times out.
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoOperationTimeoutError",
          "Timed out during connection checkout",
          namedError(
            "MongoWaitQueueTimeoutError",
            "Timed out while checking out a connection from connection pool",
          ),
        ),
      ),
    ).toBe(true);

    // The unwrapped wait-queue error alone (non-CSOT driver versions).
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoWaitQueueTimeoutError",
          "Timed out while checking out a connection from connection pool",
        ),
      ),
    ).toBe(true);
  });

  it("matches a socket read timeout under CSOT", () => {
    // MongoOperationTimeoutError thrown by Connection#readMany when the
    // health check's bounded ping hits timeoutMS mid-read.
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoOperationTimeoutError",
          "Timed out during socket read (2499ms)",
        ),
      ),
    ).toBe(true);
  });

  it("matches a roundtrip estimate above the remaining CSOT budget", () => {
    expect(
      isTransientMongoNetworkError(
        namedError(
          "MongoOperationTimeoutError",
          "Server roundtrip time is greater than the time remaining",
        ),
      ),
    ).toBe(true);
  });

  it("matches server monitor and socket connect timeouts", () => {
    expect(
      isTransientMongoNetworkError(
        new Error("connection <monitor> to 34.56.108.77:27017 timed out"),
      ),
    ).toBe(true);
    expect(
      isTransientMongoNetworkError(
        new Error("connection 7 to 35.193.60.195:27017 timed out"),
      ),
    ).toBe(true);
    expect(
      isTransientMongoNetworkError(
        new Error(
          "Socket 'secureConnect' timed out after 30006ms (connectTimeoutMS: 30000)",
        ),
      ),
    ).toBe(true);
  });

  it("logs transient blips at warn and durable failures at error", () => {
    const logger = { error: mock(), warn: mock() };
    const transient = namedError("MongoNetworkError", "socket hang up");
    const durable = new Error("database unavailable");

    logMongoNetworkError(logger, "mongo failed", transient);
    logMongoNetworkError(logger, "mongo failed", durable);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith("mongo failed", transient);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith("mongo failed", durable);
  });

  it("classifies the error but logs the caller's meta when given", () => {
    const logger = { error: mock(), warn: mock() };
    const transient = new Error(
      "connection <monitor> to 34.56.108.77:27017 timed out",
    );
    const meta = { message: transient.message };

    logMongoNetworkError(logger, "cycle failed", transient, meta);

    expect(logger.warn).toHaveBeenCalledWith("cycle failed", meta);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("matches the server's 'operation was interrupted' reply during a failover", () => {
    const interrupted = namedError(
      "MongoServerError",
      "operation was interrupted",
    );
    expect(isTransientMongoNetworkError(interrupted)).toBe(true);
    // The sync job worker wraps the engine error with the message in front.
    expect(
      isTransientMongoNetworkError(
        new Error(
          "Sync job calendarListSync (job-1) attempt 1 failed: operation was interrupted",
          { cause: interrupted },
        ),
      ),
    ).toBe(true);
    const byCode = new Error("interrupted");
    Object.assign(byCode, { code: 11601 });
    expect(isTransientMongoNetworkError(byCode)).toBe(true);
  });

  it("rejects unrelated failures", () => {
    expect(
      isTransientMongoNetworkError(new Error("database unavailable")),
    ).toBe(false);
    expect(isTransientMongoNetworkError("not an error")).toBe(false);
    expect(isTransientMongoNetworkError(null)).toBe(false);
  });
});

describe("withTransientMongoRetry", () => {
  it("returns on the first success", async () => {
    const operation = mock(() => Promise.resolve("ok"));
    await expect(
      withTransientMongoRetry(operation, { attempts: 3 }),
    ).resolves.toBe("ok");
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("retries transient Mongo blips then succeeds", async () => {
    const sleep = mock((_ms: number) => Promise.resolve());
    const operation = mock(() => Promise.resolve("ok"));
    operation
      .mockImplementationOnce(() =>
        Promise.reject(
          namedError("MongoNetworkError", "getaddrinfo ESERVFAIL"),
        ),
      )
      .mockImplementationOnce(() => Promise.resolve("ok"));

    await expect(
      withTransientMongoRetry(operation, { attempts: 3, delayMs: 10, sleep }),
    ).resolves.toBe("ok");
    expect(operation).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(10);
  });

  it("does not retry non-transient failures", async () => {
    const sleep = mock((_ms: number) => Promise.resolve());
    const failure = new Error("database unavailable");
    const operation = mock(() => Promise.reject(failure));

    await expect(
      withTransientMongoRetry(operation, { attempts: 3, delayMs: 10, sleep }),
    ).rejects.toBe(failure);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("rethrows the last transient failure after exhausting attempts", async () => {
    const sleep = mock((_ms: number) => Promise.resolve());
    const failure = namedError(
      "PoolClearedOnNetworkError",
      "Connection interrupted due to server monitor timeout",
    );
    const operation = mock(() => Promise.reject(failure));

    await expect(
      withTransientMongoRetry(operation, { attempts: 3, delayMs: 5, sleep }),
    ).rejects.toBe(failure);
    expect(operation).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});
