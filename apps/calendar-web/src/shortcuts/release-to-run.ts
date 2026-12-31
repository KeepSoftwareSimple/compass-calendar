import { normalizedKeyboardKey } from "@web/shortcuts/is-bare-letter-key";

/**
 * Press-to-arm, release-to-run for shortcuts that act on a visible hint (the
 * series-scope toast's 1/2, notice CTAs). Keydown arms the action and lights
 * its keycap (see `held-keys.store`); the matching keyup runs it. Escape,
 * any other key, or leaving the window cancels, so the user can back out
 * after seeing which hint lit up.
 *
 * One key is armed at a time; notices that share a key (the Google banner
 * and toast both own `G`) all run on its release. Listeners sit on `window` in the capture
 * phase so the consumed keyup never reaches document-level keyup bindings
 * (view navigation), and key repeats never leak to other digit or letter
 * consumers while the key is held.
 */

interface ArmedAction {
  code: string;
  key: string;
  runs: Set<() => void>;
}

let armed: ArmedAction | null = null;

const isSameKey = (action: ArmedAction, event: KeyboardEvent) =>
  action.code && event.code
    ? action.code === event.code
    : action.key === normalizedKeyboardKey(event);

const swallow = (event: KeyboardEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

const onKeyDown = (event: KeyboardEvent) => {
  if (!armed) return;
  if (isSameKey(armed, event)) {
    // Held key: absorb the repeats. A fresh press re-arms downstream.
    if (event.repeat) swallow(event);
    return;
  }
  if (event.key === "Escape") swallow(event);
  disarm();
};

const onKeyUp = (event: KeyboardEvent) => {
  if (!armed || !isSameKey(armed, event)) return;
  swallow(event);
  const runs = [...armed.runs];
  disarm();
  for (const run of runs) run();
};

const onBlur = () => disarm();

function disarm() {
  if (!armed) return;
  armed = null;
  window.removeEventListener("keydown", onKeyDown, true);
  window.removeEventListener("keyup", onKeyUp, true);
  window.removeEventListener("blur", onBlur);
}

/** Arms `run` for the release of the key in `event` (a keydown). */
export function runOnRelease(event: KeyboardEvent, run: () => void): void {
  const next: ArmedAction = {
    code: typeof event.code === "string" ? event.code : "",
    key: normalizedKeyboardKey(event),
    runs: new Set([run]),
  };
  if (armed && isSameKey(armed, event)) {
    armed.runs.add(run);
    return;
  }
  const wasArmed = armed !== null;
  armed = next;
  if (wasArmed) return;
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", onBlur);
}

/** Drops `run` if it is still waiting for its key's release (e.g. the
 * notice that armed it unmounted). */
export function cancelRelease(run: () => void): void {
  if (!armed?.runs.delete(run)) return;
  if (armed.runs.size === 0) disarm();
}

/** Test-only: clears any armed action. */
export function resetReleaseToRun(): void {
  disarm();
}
