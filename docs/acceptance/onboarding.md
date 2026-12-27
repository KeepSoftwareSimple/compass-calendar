# Onboarding And Teaching Surfaces

This runbook covers welcome, shortcut practice, sidebar tips, billing
gates, and the rule that at most one onboarding card or modal is on screen at
a time. Keyboard shortcut bindings themselves live in
[Shortcuts](./shortcuts.md).

Teaching surfaces and their coordinator are documented in
[Frontend Runtime Flow](../frontend/frontend-runtime-flow.md#welcome-showcase-and-first-event-handoff).

## Scope

Use this guide to validate:

- only one onboarding card or modal at a time (`RootShell` surface priority)
- the checkout celebration hiding lower-priority prompts
- the welcome flow with the mouse (every control responds to clicks)
- opt-in shortcut practice (`?play=1`, command palette, welcome footer)
- sidebar tip mute and five-minute rotation
- palette **Next time, press …** teaching (see [Shortcuts scenario 25](./shortcuts.md#scenario-25-the-palette-teaches-its-shortcuts))

The sidebar tip and the `?` legend are not onboarding cards and may appear
alongside a card when the coordinator allows it.

Do not use this guide for full shortcut parity (see `shortcuts.md`) or auth
flows (see `auth.md`).

## Setup

1. Start the app with `bun run dev:web` (anonymous IndexedDB is enough for
   most scenarios).
2. Use a fresh browser profile or clear cookies and local storage unless a
   scenario needs persisted flags.
3. Use a desktop viewport (onboarding overlays are skipped on mobile OSes).

Helpful storage keys:

- `compass.onboarding.has-seen-welcome`
- `compass.onboarding.welcome-exit` (which welcome CTA closed the modal)
- `compass.onboarding.has-seen-shortcut-showcase`
- `compass.onboarding.shortcut-showcase-outcome` (`finished` or `skipped`)
- `compass.onboarding.first-event-done`
- `compass.shortcuts.tips-muted` (`STORAGE_KEYS.SHORTCUT_TIPS_MUTED`)
- `compass.pointer-hint.dismissed-permanently`
  (`STORAGE_KEYS.POINTER_HINT_DISMISSED_PERMANENTLY`)

Automated coverage: `e2e/onboarding/welcome-mouse.spec.ts`,
`e2e/onboarding/shortcut-showcase.spec.ts`,
`e2e/onboarding/billing-gate-hides-prompts.spec.ts`, and
`e2e/billing/signup-trial-step.spec.ts`.

---

## Scenario 1: One Surface At A Time

### UX

`RootShell` owns an ordered list of teaching surfaces. Only the highest-priority
surface that wants the screen is mounted. Lower surfaces wait their turn.

Priority (highest first): checkout celebration, welcome modal,
Shortcut Showcase, welcome guide, connect-calendar prompt, first-event prompt,
palette `PointerHint`. While `?auth=trial` keeps the signup trial step open,
`RootShell` suppresses calendar onboarding so Checkout owns the screen.

### Steps

1. Open `/week` as a first-time anonymous visitor.
2. Confirm the welcome dialog is visible.
3. Dismiss welcome with **Explore without an account**.
4. Open the command palette and start **Practice shortcuts**.
5. While shortcut practice is open, confirm no first-event card stacks on top.

### Expected Results

- Step 2: only the welcome dialog is an onboarding card; no connect-calendar
  or first-event card appears underneath.
- Step 5: the practice region is the sole onboarding card; the first-event
  complementary card stays hidden until practice closes.

---

## Scenario 2: Welcome Flow With The Mouse

### UX

Every welcome control works with the mouse. No screen refuses clicks or shows
"No clicks allowed".

### Steps

1. Open `/week` in a fresh profile.
2. Click **Get started for free**.
3. Expand each FAQ row by clicking its question button.
4. Click **Next**, then click **Practice the shortcuts** in the footer.
5. On shortcut practice, click **Start practicing**.

### Expected Results

- Each click advances or toggles state; focus and `aria-expanded` update on
  FAQ rows.
- Shortcut practice opens from the footer link without requiring keyboard shortcuts.
- Covered by `e2e/onboarding/welcome-mouse.spec.ts`.

---

## Scenario 3: Shortcut Practice Is Opt-In

### UX

Shortcut practice does not auto-start when welcome closes or after signup. Entry
points are the welcome footer link, `?play=1`, and the command palette
(**Practice shortcuts**).

### Steps

1. Fresh profile on `/week`; complete welcome with **Explore without an account**.
2. Confirm shortcut practice is closed.
3. Open `/week?play=1`.
4. Open the command palette and run **Practice shortcuts** after closing practice.

### Expected Results

- Step 2: no Shortcut practice region.
- Step 3: shortcut practice how-to card opens; `play=` is stripped from the URL.
- Step 4: practice reopens from the palette.
- Covered by `e2e/onboarding/shortcut-showcase.spec.ts`.

---

## Scenario 4: Sidebar Tip Mute

### UX

The sidebar status bar rotates shortcut tips every five minutes for most
levels. **Newcomer** browsers (level 1) re-rank tips every 60 seconds and
prefer tips that match pointer intents detected this session
(`rankShortcutHints` + `detectedIntents()`).

Mute is via the command palette **Hide shortcut tips** / **Show shortcut
tips**. Sidebar tips, palette pills, and pointer-intent pills share
`compass.shortcuts.tips-muted`.

### Steps

1. Load `/week` after welcome and showcase flags are set (signed-in or
   explore-without-account with sample events).
2. Open the sidebar if collapsed; note the tip in the status bar.
3. Open the command palette and run **Hide shortcut tips**.
4. Open the command palette, run **Create event**, and confirm no **Next time,
   press …** pill appears.
5. Click an event card and confirm no pointer-intent pill appears either.
6. Open the palette and run **Show shortcut tips**.
7. Run **Create event** again and click an event card; confirm pills return.

### Expected Results

- Step 3: the sidebar tip disappears and stays hidden after reload.
- Steps 4–5: no palette or pointer `PointerHint` pill while muted.
- Step 7: pills return after tips are shown again.
- Newcomer cadence and skip keys persist in localStorage only (no server sync).

---

## Scenario 5: Free Calendar After Signup

### UX

On hosted billing, email or OAuth signup finishes in `awaiting_checkout`.
Compass Calendar is free, so the calendar is writable at once and no trial step
or billing gate opens. Anonymous events move to the account at sign-in. A
trial link (`/week?auth=trial`) still opens the optional trial step for paid
Meetings features.

### Steps

1. On staging (or the `e2e/billing/` mocks), sign up a fresh hosted account
   with billing enforcement on.
2. Create and save an event.
3. Open `/week?auth=trial`, then press Escape.

### Expected Results

- Step 2: the event saves, with no trial step, banner or billing gate.
- Step 3: the trial step opens, and closing it leaves the calendar writable.
- Covered by `e2e/billing/explore-before-trial.spec.ts`,
  `signup-first-event-trial.spec.ts` and `signup-trial-step.spec.ts`.
