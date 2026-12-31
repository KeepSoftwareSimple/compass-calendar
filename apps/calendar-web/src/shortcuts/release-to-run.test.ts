import {
  cancelRelease,
  resetReleaseToRun,
  runOnRelease,
} from "@web/shortcuts/release-to-run";
import { afterEach, describe, expect, it, mock } from "bun:test";

const keyEvent = (type: "keydown" | "keyup", init: KeyboardEventInit) =>
  new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });

const arm = (run: () => void, init: KeyboardEventInit = { key: "s" }) =>
  runOnRelease(keyEvent("keydown", init), run);

const fire = (type: "keydown" | "keyup", init: KeyboardEventInit) => {
  const event = keyEvent(type, init);
  document.dispatchEvent(event);
  return event;
};

describe("runOnRelease", () => {
  afterEach(resetReleaseToRun);

  it("runs once on the matching keyup and swallows that keyup", () => {
    const run = mock();
    arm(run);

    const release = fire("keyup", { key: "s" });
    expect(run).toHaveBeenCalledTimes(1);
    expect(release.defaultPrevented).toBe(true);

    fire("keyup", { key: "s" });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("absorbs key repeats while held", () => {
    const run = mock();
    arm(run, { key: "1", code: "Digit1" });

    const repeat = fire("keydown", { key: "1", code: "Digit1", repeat: true });
    expect(repeat.defaultPrevented).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  it("cancels on Escape, another key, blur, or cancelRelease", () => {
    const run = mock();

    arm(run);
    const escapeDown = fire("keydown", { key: "Escape" });
    expect(escapeDown.defaultPrevented).toBe(true);
    fire("keyup", { key: "s" });

    arm(run);
    fire("keydown", { key: "k" });
    fire("keyup", { key: "s" });

    arm(run);
    window.dispatchEvent(new Event("blur"));
    fire("keyup", { key: "s" });

    arm(run);
    cancelRelease(run);
    fire("keyup", { key: "s" });

    expect(run).not.toHaveBeenCalled();
  });

  it("runs every action armed on the same key", () => {
    const banner = mock();
    const toast = mock();
    arm(banner, { key: "g" });
    arm(toast, { key: "g" });

    fire("keyup", { key: "g" });
    expect(banner).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
