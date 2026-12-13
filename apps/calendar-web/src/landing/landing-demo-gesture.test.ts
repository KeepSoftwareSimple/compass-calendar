import { describe, expect, it } from "bun:test";

const JOURNEY_PATH = `${import.meta.dir}/journey.js`;

/** Top-level helpers in journey.js, evaluated the same way the landing page loads them. */
async function loadJourneyHelpers() {
  const source = await Bun.file(JOURNEY_PATH).text();
  const block = source.slice(
    source.indexOf("const KNOWN_COMMANDS"),
    source.indexOf("function startDesktopDemo"),
  );
  const runner = new Function(
    `${block}\nreturn { terminalGestureHint, shouldRedirectToGestureHint };`,
  );
  return runner() as {
    terminalGestureHint: (
      stage: number,
      draftTime: number,
      draftDay: number,
      noon: number,
      maxDay: number,
    ) => string | null;
    shouldRedirectToGestureHint: (
      stage: number,
      name: string,
      command: string,
    ) => boolean;
  };
}

describe("landing demo gesture hints", () => {
  it("prints shift-arrow terminal hints for nudge and move", async () => {
    const { terminalGestureHint } = await loadJourneyHelpers();
    const noon = 12 * 60;
    expect(terminalGestureHint(1, 11 * 60, 4, noon, 6)).toBe(
      "To nudge the draft, hold Shift and press ↓ (or click Later).",
    );
    expect(terminalGestureHint(2, noon, 4, noon, 6)).toBe(
      "To move the draft, hold Shift and press → (or click Next day).",
    );
  });

  it("redirects unknown input on nudge/move but not help or near misses", async () => {
    const { shouldRedirectToGestureHint } = await loadJourneyHelpers();
    expect(shouldRedirectToGestureHint(1, "noon", "noon")).toBe(true);
    expect(shouldRedirectToGestureHint(1, "12p", "12p")).toBe(true);
    expect(shouldRedirectToGestureHint(1, "coffee", "coffee")).toBe(true);
    expect(shouldRedirectToGestureHint(1, "help", "help")).toBe(false);
    expect(shouldRedirectToGestureHint(1, "hlep", "hlep")).toBe(false);
    expect(shouldRedirectToGestureHint(0, "noon", "noon")).toBe(false);
  });
});
