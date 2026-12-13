# Pointer intent

When a newcomer reaches for the mouse on the calendar grid or chrome, Compass
infers what they were trying to do, shows the keys that do it once in the
existing top-center `PointerHint` pill, and stops teaching that intent after
the user invokes the named shortcut or hits the session rules below.

Grid clicks are never blocked. Chrome controls stay mouse-operable and teach on
the working click. `/life` and mobile skip the tracker entirely.

## Intent table

| Signal | Taught registry ids | Pill copy (placeholders become keycaps) |
| --- | --- | --- |
| Event card click (no drag), first-time coach | the card's jump label, then Enter | Type {label} then {Enter} to open it. Anytime: {f} shows every event's jump key, {Esc} hides them. |
| Event card click (no drag), after the coach | `edit-open`, `edit-menu` | Press {0} to open, {1} for the menu. |
| Timed slot click | `create-typed-time`, `create-timed` | Type HHMM for that slot, or press {1}. |
| All-day slot click | `create-allday` | Press {0} for an all-day event. |
| Card drag (8px+) | `edit-move-later`, `edit-move-hour-later` | {0} moves 15 min. {1} moves an hour. |
| Three vertical wheel gestures on `#mainGrid` | `nav-scroll-hour-down`, `nav-today` | {0} scrolls an hour. {1} jumps to now. |
| Horizontal swipe week nav | `nav-next` or `nav-previous` | Next time, press {0}. |
| Header or other chrome click with a registry shortcut | that id | Next time, press … (default pill shape) |
| Form field click (location, etc.) | `edit-jump-field-digit` | Mod+digit chip flash plus pill |
| Right-click opens event menu | `edit-menu` | Next time, press {Space}. |
| Hover-hunt (4s, 3+ targets) | `focus-page-jump` | Hold Mod/Cmd to see where you can jump. |

Card click also arms event jump (`requestPointerEventJump`) so Enter opens the
event the user clicked. Hover-hunt briefly reveals page-jump chips so the hold
hint is demonstrated, not described.

## Rules

- **Event jump coach.** Until the browser has opened a clicked event by typing
  its jump label and Enter, every event card click shows an interactive coach
  in the pill instead of the once-per-session Enter hint. Typed keys light up
  and the next key pulses. The coach stays until the user finishes, jump mode
  ends (Esc, blur), or they dismiss it. On success it briefly shows a check and
  "Nice. That's the keyboard way.", then sets
  `compass.shortcuts.event-jump-coach-learned` and retires. A plain Enter on the
  already-focused card opens the event but does not count. Mute, tips off, app
  lock and Explorer still apply; a visible pill does not block it.

- **Empty grid clicks (timed slot and all-day).** Every intentional empty-grid
  click shows the keyboard-create pill, matching the Mac app. These intents skip
  once-per-session, the three-hint session cap, retire-on-use, and the Explorer
  cutoff. Mute, tips off (permanent dismiss), app lock, and one-tip-at-a-time
  still apply. Do not remove or suppress this hint because of PostHog dead-click
  metrics: empty-grid clicks are deliberate teaching, not dead UI.
- **Once per intent per session.** Each other named intent teaches at most once.
- **Session cap.** At most three pointer-sourced pills per session
  (`MAX_POINTER_HINTS_PER_SESSION`), counting grid, chrome and form-field
  hints other than empty-slot clicks. The right-click `m` tip is capped
  separately, at once per session.
- **Retire on use.** No hint for a registry id the per-browser usage profile
  already records as invoked (empty-slot clicks excepted).
- **Level 2 (Explorer).** No grid, chrome or form-field hints once the browser
  reaches Explorer (four shortcuts used), except empty-slot clicks. The
  right-click `m` tip is the one other exception: it teaches once per session
  regardless of level, because sharing the gate would pull the level reader
  into the context menu's boot chunk.
- **Muted and dismissed.** `compass.shortcuts.tips-muted` and
  `compass.pointer-hint.dismissed-permanently` suppress pills. Palette and
  pointer sources share the same store.
- **App lock.** No hints while billing gate, auth modal, or another onboarding
  surface holds the app lock.
- **One channel.** Hints use `PointerHint` in the `pointerHint` onboarding
  slot (lowest priority). It also paints beside the first-event card, since
  the pill sits top-center and the card sits in the bottom notice stack.
  Attempts carry `source: "palette" | "pointer"`, optional `message`, and
  `keys` for placeholder expansion.
- **Surface slot.** Only one pill at a time; a visible pill blocks another pulse.

Context menu **Edit**, **Duplicate**, **Delete**, **Hide**, and color swatches
refuse a real pointer click with the existing “Keyboard only, press …” toast;
keyboard paths still run.

## Telemetry

1. `pointer_intent_detected { intent, view }` on every classified intent, even
   when no pill is shown (muted, retired, capped, or Explorer).
2. `pointer_hint_shown { intent, shortcut_id, view, source }` when the pill
   renders (`source` is `pointer` or `palette`).
3. `event_jump_coach_completed { label }` when the coach's label plus Enter
   opens the event (the coach's own `pointer_hint_shown` carries `coach: true`).
4. `pointer_hint_dismissed` when the user clicks the pill X (persists dismiss).
5. Funnel to watch: detected → shown → `shortcut_invoked` for the taught id
   within 60 seconds.

## File map

- Intent model and copy: `apps/calendar-web/src/views/Week/pointer-intent/pointer-intent.ts`
- Capture-phase grid tracker: `apps/calendar-web/src/views/Week/pointer-intent/attachPointerIntentTracker.ts`
- Notify + PostHog: `apps/calendar-web/src/views/Week/pointer-intent/pointer-intent.actions.ts`
- Teach policy (cap, mute, lock, Explorer, usage), shared by the grid, chrome and form-field hints: `apps/calendar-web/src/shortcuts/pointer-intent/pointer-hint.teach-policy.ts`
- Grid intent adapter for that policy: `apps/calendar-web/src/views/Week/pointer-intent/pointer-intent.teach-policy.ts`
- Session counters: `apps/calendar-web/src/views/Week/pointer-intent/pointer-intent.session.ts`
- Chrome click teach helper: `apps/calendar-web/src/shortcuts/pointer-intent/pulseClickTaughtShortcut.ts`
- Real-pointer click predicate: `apps/calendar-web/src/shortcuts/pointer-intent/real-mouse-click.ts`
- Context menu M teach: `apps/calendar-web/src/shortcuts/context-menu/context-menu-pointer-hint.ts`
- Event jump coach: `apps/calendar-web/src/components/PointerHint/EventJumpCoach.tsx`
- Pill UI + store: `apps/calendar-web/src/components/PointerHint/PointerHint.tsx`,
  `apps/calendar-web/src/shortcuts/keyboard-only/pointer-hint.store.ts`
- Event jump bridge: `apps/calendar-web/src/shortcuts/keyboard-only/pointer-grid-bridge.ts`
- Newcomer sidebar cadence (60 s): `apps/calendar-web/src/shortcuts/tips/useShortcutHintContext.ts`
- Intent-aware tip ranking: `apps/calendar-web/src/shortcuts/tips/rankShortcutHints.ts`

Acceptance: [Shortcuts scenario 13](../acceptance/shortcuts.md#scenario-13-the-mouse-teaches-the-keyboard),
[Onboarding scenario 5](../acceptance/onboarding.md#scenario-5-sidebar-tip-mute).
E2e: `e2e/timed/mouse-teaches.spec.ts`, `e2e/accessibility/teaching-surface-a11y.spec.ts`.
