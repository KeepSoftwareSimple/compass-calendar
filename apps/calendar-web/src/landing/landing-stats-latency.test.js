import { loadPublicStatsFormatFromJourney } from "@web/landing/landing-journey-public-stats-format";
import {
  readPublicStats,
  resetPublicStatsClientForTests,
} from "@web/landing/public-stats";
import { afterEach, beforeAll, expect, test } from "bun:test";

const MOCK_API_DELAY_MS = 400;
const MOCK_IMPORT_DELAY_MS = 50;

let formatPublicStatsOutput;

beforeAll(async () => {
  ({ formatPublicStatsOutput } = await loadPublicStatsFormatFromJourney());
});

afterEach(() => {
  resetPublicStatsClientForTests();
});

test("enter-to-output: prefetched stats beats lazy-import plus delayed API", async () => {
  globalThis.fetch = () =>
    new Promise((resolve) => {
      setTimeout(
        () => resolve(Response.json({ signups: 1, events: 2 })),
        MOCK_API_DELAY_MS,
      );
    });

  const coldStart = performance.now();
  await new Promise((resolve) => setTimeout(resolve, MOCK_IMPORT_DELAY_MS));
  await readPublicStats("/api");
  const coldMs = performance.now() - coldStart;
  resetPublicStatsClientForTests();

  globalThis.fetch = () =>
    new Promise((resolve) => {
      setTimeout(
        () => resolve(Response.json({ signups: 1, events: 2 })),
        MOCK_API_DELAY_MS,
      );
    });
  await readPublicStats("/api");

  const warmStart = performance.now();
  const stats = await readPublicStats("/api");
  formatPublicStatsOutput(stats);
  const warmMs = performance.now() - warmStart;

  expect(coldMs).toBeGreaterThanOrEqual(
    MOCK_API_DELAY_MS + MOCK_IMPORT_DELAY_MS - 5,
  );
  expect(warmMs).toBeLessThan(10);
  expect(warmMs).toBeLessThan(coldMs / 10);
});
