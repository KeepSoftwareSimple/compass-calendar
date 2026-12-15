import {
  daysSinceFirstCode,
  formatFirstCodeDaysLine,
  formatPublicStatsOutput,
  readPublicStats,
  resetPublicStatsClientForTests,
  schedulePublicStatsPrefetch,
} from "@web/landing/public-stats";
import { afterEach, expect, spyOn, test } from "bun:test";

afterEach(() => {
  resetPublicStatsClientForTests();
});

test("days since Feb 1, 2021 uses the visitor local calendar", () => {
  expect(
    daysSinceFirstCode(new Date(2026, 11, 14), {
      year: 2021,
      month: 1,
      day: 1,
    }),
  ).toBe(2142);
  expect(formatFirstCodeDaysLine(2142)).toBe(
    "2,142 days since the first line of code (Feb 1, 2021)",
  );
});

test("formats three stats lines when the API succeeds", () => {
  const output = formatPublicStatsOutput(
    { signups: 1073, events: 12_345 },
    new Date(2026, 11, 14),
  );
  expect(output).toBe(
    [
      "1,073 people have signed up for Compass",
      "12,345 events processed by Compass",
      "2,142 days since the first line of code (Feb 1, 2021)",
    ].join("\n"),
  );
});

test("still prints the days line when the API fails", () => {
  const output = formatPublicStatsOutput(null, new Date(2026, 11, 14));
  expect(output).toBe(
    [
      "Stats unavailable.",
      "2,142 days since the first line of code (Feb 1, 2021)",
    ].join("\n"),
  );
});

test("prefetch shares one in-flight request for /api/public/stats", async () => {
  const idle = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = (cb) => {
    cb();
    return 0;
  };
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
    schedulePublicStatsPrefetch("https://api.example/api");
    await Promise.resolve();
    const first = readPublicStats("https://api.example/api");
    const second = readPublicStats("https://api.example/api");
    expect(request).toHaveBeenCalledWith(
      "https://api.example/api/public/stats",
      expect.objectContaining({ credentials: "omit" }),
    );
    expect(request).toHaveBeenCalledTimes(1);
    finish(Response.json({ signups: 10, events: 20 }));
    expect(await first).toEqual({ signups: 10, events: 20 });
    expect(await second).toEqual({ signups: 10, events: 20 });
  } finally {
    request.mockRestore();
    if (idle) globalThis.requestIdleCallback = idle;
    else delete globalThis.requestIdleCallback;
  }
});

test("readPublicStats after prefetch finishes without waiting on fetch", async () => {
  const request = spyOn(globalThis, "fetch").mockImplementation(() =>
    Promise.resolve(Response.json({ signups: 3, events: 4 })),
  );
  const now = spyOn(performance, "now");
  try {
    const delayedFetch = 500;
    request.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () => resolve(Response.json({ signups: 3, events: 4 })),
            delayedFetch,
          );
        }),
    );
    await readPublicStats("https://api.example/api");
    expect(request).toHaveBeenCalledTimes(1);
    now.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const start = performance.now();
    const stats = await readPublicStats("https://api.example/api");
    const elapsed = performance.now() - start;
    expect(stats).toEqual({ signups: 3, events: 4 });
    expect(elapsed).toBeLessThan(5);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
    now.mockRestore();
  }
});
