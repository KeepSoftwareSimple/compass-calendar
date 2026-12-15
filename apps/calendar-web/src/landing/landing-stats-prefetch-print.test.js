import { loadPublicStatsFormatFromJourney } from "@web/landing/landing-journey-public-stats-format";
import {
  readPublicStats,
  resetPublicStatsClientForTests,
  schedulePublicStatsPrefetch,
} from "@web/landing/public-stats";
import { beforeAll, expect, test } from "bun:test";

let formatPublicStatsOutput;

beforeAll(async () => {
  ({ formatPublicStatsOutput } = await loadPublicStatsFormatFromJourney());
});

test("terminal print after prefetch does not wait on a second fetch", async () => {
  let resolveFetch;
  const fetchStarted = [];
  globalThis.fetch = () => {
    fetchStarted.push(performance.now());
    return new Promise((resolve) => {
      resolveFetch = () =>
        resolve(Response.json({ signups: 100, events: 200 }));
    });
  };
  globalThis.requestIdleCallback = (cb) => {
    cb();
    return 0;
  };

  try {
    schedulePublicStatsPrefetch("/api");
    const pending = readPublicStats("/api");
    resolveFetch();
    await pending;

    const enterAt = performance.now();
    const stats = await readPublicStats("/api");
    const outputAt = performance.now();
    const output = formatPublicStatsOutput(stats);

    expect(output).toContain("100 people have signed up for Compass");
    expect(outputAt - enterAt).toBeLessThan(10);
    expect(fetchStarted).toHaveLength(1);
  } finally {
    resetPublicStatsClientForTests();
    delete globalThis.requestIdleCallback;
  }
});
