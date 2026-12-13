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
    `${block}\nreturn { looksLikeTimeInput, terminalGestureHint, shouldRedirectToGestureHint };`,
  );
  return runner() as {
    looksLikeTimeInput: (command: string) => boolean;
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
      time: number | null,
    ) => boolean;
  };
}

describe("landing demo gesture hints", () => {
  it("detects common time-like typos during nudge", async () => {
    const { looksLikeTimeInput } = await loadJourneyHelpers();
    expect(looksLikeTimeInput("noon")).toBe(true);
    expect(looksLikeTimeInput("12p")).toBe(true);
    expect(looksLikeTimeInput("12pm")).toBe(true);
    expect(looksLikeTimeInput("11:30")).toBe(true);
    expect(looksLikeTimeInput("coffee")).toBe(false);
  });

  it("prints a shift-arrow terminal hint on the nudge step", async () => {
    const { terminalGestureHint } = await loadJourneyHelpers();
    const noon = 12 * 60;
    expect(terminalGestureHint(1, 11 * 60, 4, noon, 6)).toBe(
      "To nudge the draft, hold Shift and press ↓ (or click Later).",
    );
  });

  it("redirects unknown input on the nudge step but keeps help", async () => {
    const { shouldRedirectToGestureHint } = await loadJourneyHelpers();
    expect(shouldRedirectToGestureHint(1, "noon", "noon", null)).toBe(true);
    expect(shouldRedirectToGestureHint(1, "12p", "12p", 12 * 60)).toBe(true);
    expect(shouldRedirectToGestureHint(1, "help", "help", null)).toBe(false);
    expect(shouldRedirectToGestureHint(0, "noon", "noon", null)).toBe(false);
  });

  it("documents the explicit nudge copy in journey.js", async () => {
    const journey = await Bun.file(JOURNEY_PATH).text();
    expect(journey).toContain("Get it to noon.");
    expect(journey).toContain("setDraftHintGesture");
    expect(journey).toContain("to nudge it later.");
  });
});
