/**
 * Tests for the migration runners.
 */

import { createMockOfflineDataStore } from "@web/__tests__/utils/storage/mock-offline-data-store.util";
import { DEMO_DATA_SEED_FLAG_KEY } from "@web/common/storage/migrations/external/demo-data-seed";
import {
  runAllMigrations,
  runDataMigrations,
  runExternalMigrations,
} from "@web/common/storage/migrations/migrations";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

describe("storage migrations", () => {
  let consoleLogSpy: ReturnType<typeof spyOn>;
  let consoleErrorSpy: ReturnType<typeof spyOn>;
  let consoleWarnSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    localStorage.removeItem(DEMO_DATA_SEED_FLAG_KEY);
    consoleLogSpy = spyOn(console, "log").mockImplementation(() => {});
    consoleErrorSpy = spyOn(console, "error").mockImplementation(() => {});
    consoleWarnSpy = spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    localStorage.removeItem(DEMO_DATA_SEED_FLAG_KEY);
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  describe("runDataMigrations", () => {
    it("runs registered data migrations once and records completion", async () => {
      const store = createMockOfflineDataStore();
      const completed = new Set<string>();
      store.getMigrationRecords.mockImplementation(async () =>
        [...completed].map((id) => ({ id })),
      );
      store.setMigrationRecord.mockImplementation(async (id: string) => {
        completed.add(id);
      });

      await expect(runDataMigrations(store)).resolves.toBeUndefined();
      expect(store.setMigrationRecord).toHaveBeenCalledWith(
        "demo-pipe-occurrence-id-v1",
      );

      store.setMigrationRecord.mockClear();
      await runDataMigrations(store);
      expect(store.setMigrationRecord).not.toHaveBeenCalled();
    });
  });

  describe("runExternalMigrations", () => {
    it("skips migrations when localStorage flags are already set", async () => {
      localStorage.setItem(DEMO_DATA_SEED_FLAG_KEY, "completed");

      const store = createMockOfflineDataStore();

      await runExternalMigrations(store);

      expect(store.putEvents).not.toHaveBeenCalled();
    });

    it("runs the demo-data seed and sets its flag when not previously completed", async () => {
      const store = createMockOfflineDataStore();

      await runExternalMigrations(store);

      expect(store.putEvents).toHaveBeenCalled();
      expect(localStorage.getItem(DEMO_DATA_SEED_FLAG_KEY)).toBe("completed");
    });
  });

  describe("runAllMigrations", () => {
    it("runs data then external migrations without error", async () => {
      const store = createMockOfflineDataStore();

      await expect(runAllMigrations(store)).resolves.toBeUndefined();
      expect(localStorage.getItem(DEMO_DATA_SEED_FLAG_KEY)).toBe("completed");
    });
  });
});
