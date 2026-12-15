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

test("prints the date it counts from, not a fixed caption", () => {
  // The count and the parenthetical are one definition. Moving the anchor has
  // to move both, or the line reads "N days since ... (some other date)".
  const march = { year: 2021, month: 2, day: 1 };
  expect(daysSinceFirstCode(new Date(2026, 11, 14), march)).toBe(2114);
  expect(formatFirstCodeDaysLine(2114, march)).toBe(
    "2,114 days since the first line of code (Mar 1, 2021)",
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

test("shares one in-flight prefetch for /api/public/stats", async () => {
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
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
  }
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
