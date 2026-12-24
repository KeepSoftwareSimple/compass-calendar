# Feature File Map

Use this document to find the first files to inspect for common Compass changes.

## App Boot And Routing

- Frontend bootstrap: `apps/calendar-web/src/index.tsx`
- App provider tree: `apps/calendar-web/src/components/App/App.tsx`
- Root authenticated shell: `apps/calendar-web/src/views/Root.tsx`
- Router config: `apps/calendar-web/src/routers/index.tsx`
- Router loaders: `apps/calendar-web/src/routers/loaders.ts`
- Client version polling: `apps/calendar-web/src/components/Sidebar/SidebarActions/useVersionCheck.ts`
- Update CTA wiring: `apps/calendar-web/src/components/Sidebar/SidebarActions/SidebarActions.tsx`

## Authentication And Session

- Session initialization and SuperTokens wiring: `apps/calendar-web/src/auth/compass/session/SessionProvider.tsx`
- User profile bootstrap: `apps/calendar-web/src/auth/compass/user/context/UserProvider.tsx`
- Google authorization app flow: `apps/calendar-web/src/auth/google/authorization`
- Google redirect callback: `apps/calendar-web/src/views/GoogleAuthCallback/GoogleAuthCallback.tsx`
- Google authorization intent storage: `apps/calendar-web/src/auth/google/authorization/google-authorization.storage.ts`
- Auth schemas: `apps/calendar-web/src/auth/compass/schemas/auth.schemas.ts`
- Backend auth routes: `packages/backend/src/auth/auth.routes.config.ts`
- Backend auth controllers/services: `packages/backend/src/auth/controllers`, `packages/backend/src/auth/services`

## Events

- Shared event schema/types: `packages/core/src/types/event.contracts.ts`
- Event helpers and recurrence utilities: `packages/core/src/util/event`
- Web Event reads, cache utilities, and view models: `apps/calendar-web/src/events/queries`
- Web Event persisted mutations and pending state: `apps/calendar-web/src/events/mutations`
- Web Event draft/interaction Zustand state: `apps/calendar-web/src/events/stores/draft.store.ts`
- Undo/redo history: `apps/calendar-web/src/events/stores/undo.store.ts`, `apps/calendar-web/src/events/mutations/useUndoRedo.ts`. Series-wide writes stay as a visible refusal in v1: [Undo of recurring-series writes (v1)](../features/undo-series.md).
- Event API/repositories: `apps/calendar-web/src/events/event.api.ts`, `apps/calendar-web/src/events/repositories`
- Backend event routes: `packages/backend/src/event/event.routes.config.ts`
- Backend event controller/service: `packages/backend/src/event/controllers/event.controller.ts`, `packages/backend/src/event/services/event.service.ts`

## Hidden Events

Product overview: [Hidden Events](../features/hidden-events.md).

- Shared contracts (`HiddenEventIdsResponseSchema`, `SetEventHiddenInputSchema`): `packages/core/src/types/event-visibility.contracts.ts`
- Web query, optimistic toggle, localStorage fallback: `apps/calendar-web/src/events/hidden/hidden-events.query.ts`, `hidden-events.api.ts`, `hidden-events.storage.ts`
- Timed-deck layout (hidden ids out of overlap grouping): `apps/calendar-web/src/grid/layout/timed-deck.layout.ts`
- Overlap readability guard (scenario corpus, invariants, floors): `apps/calendar-web/src/grid/layout/overlap-scenarios/`
- Strip width: `apps/calendar-web/src/grid/grid.constants.ts` (`HIDDEN_EVENT_STRIP_WIDTH`)
- Cards (8px `rounded-full` strip, `Hidden ` accessible prefix): `apps/calendar-web/src/grid/components/TimedEventCard.tsx`, `AllDayEventCard.tsx`
- Context menu Hide / Show event: `apps/calendar-web/src/components/ContextMenu/ContextMenuItems.tsx`
- Bare `x` shortcut: `apps/calendar-web/src/shortcuts/hide-event/useHideEventShortcut.ts`
- Legend row `edit-hide`: `apps/calendar-web/src/shortcuts/shortcuts.registry.ts`
- Backend Mongo record, unique index, GET/PUT `/api/user/hidden-events`: `packages/backend/src/user/hidden-event.record.ts`, `packages/backend/src/user/user-indexes.ts`, `packages/backend/src/user/services/hidden-event.service.ts`, `packages/backend/src/user/user.routes.config.ts`, `packages/backend/src/user/controllers/user.controller.ts`
- E2e: `e2e/calendars/calendar-experience.spec.ts`

## Attendees, Contacts, And RSVP

Full flow diagram, invitation-intent semantics, merge/replay rules, contacts
consent flow, and named warts: [Attendees, Contacts, And
RSVP](../features/attendees.md).

- Attendee/RSVP write contracts: `packages/core/src/types/event-command.contracts.ts`, `packages/core/src/types/event-attendance.contracts.ts`
- Guest-list editor: `apps/calendar-web/src/views/Forms/EventForm/AttendeeField/AttendeeField.tsx`
- RSVP status badge and tally: `apps/calendar-web/src/views/Forms/EventForm/AttendeeRsvpStatus.tsx`, `apps/calendar-web/src/events/attendee-rsvp.ts`, `apps/calendar-web/src/views/Forms/EventForm/EventDetailsSection.tsx`
- Save-time invitation prompt: `apps/calendar-web/src/views/Forms/EventForm/SendInvitationsDialog.tsx`, `apps/calendar-web/src/views/Forms/hooks/useSaveEventForm.ts`
- RSVP control and scope dialog: `apps/calendar-web/src/views/Forms/EventForm/RsvpControl.tsx`, `apps/calendar-web/src/views/Forms/EventForm/RsvpScopeDialog.tsx`
- Contact suggestions hook: `apps/calendar-web/src/views/Forms/EventForm/AttendeeField/useContactSuggestions.ts`
- Backend translation (create/update/delete/rsvp commands, `ATTENDEES_UNSUPPORTED`): `packages/backend/src/common/services/sync-service/event-command.translation.ts`, `packages/backend/src/event/controllers/event.controller.ts`
- Backend contacts proxy: `packages/backend/src/contacts/controllers/contacts.controller.ts`
- Sync attendee merge and RSVP execution: `packages/sync/src/domain/merge-update-content.ts`, `packages/sync/src/domain/provider-command.service.ts`
- Sync Google writer/people adapters: `packages/sync/src/providers/google/google-event-writer.adapter.ts`, `packages/sync/src/providers/google/google-people.adapter.ts`
- E2e coverage: `e2e/attendees/`

## Meeting Links (Google Meet, Microsoft Teams)

Create-only: the browser asks the provider to mint a link with
`createConference`; sync's update command has no conference channel.

- Browser create flag and conference kind labels: `CreateEventInputSchema.createConference` in `packages/core/src/types/event-command.contracts.ts`, `CONFERENCE_KIND_LABEL` in `packages/core/src/types/calendar.contracts.ts`
- Capability gate (`capabilities.conferenceKinds`, never a provider name): `creatableConferenceKind` in `apps/calendar-web/src/calendars/calendar.util.ts`
- "Add <kind>" switch and the `e m` / `Mod+=` meeting-link field: `apps/calendar-web/src/views/Forms/EventForm/EventForm.tsx`, `packages/core/src/shortcuts/edit-sequence.fields.ts`, `apps/calendar-web/src/common/utils/form/form.util.ts`
- Save-time belt (drops the flag when the target calendar cannot mint a link): `apps/calendar-web/src/views/Forms/hooks/useSaveEventForm.ts`
- Post-save "Copy link" toast (`L`): `apps/calendar-web/src/common/utils/toast/conference-link-added.toast.tsx`, shown from the create path in `apps/calendar-web/src/events/mutations/useEventMutations.ts`
- Event links (meeting link, then URLs in location and description; "Add link" writes a line into the description so it syncs like any description link): `apps/calendar-web/src/events/event-links.util.ts`, `apps/calendar-web/src/views/Forms/EventForm/EventLinksField.tsx`
- Open and copy the first link (`Mod+Shift+O`, `Mod+Shift+L`) on the form, context menu or focused grid event: `apps/calendar-web/src/shortcuts/event-links/useEventLinkShortcuts.ts`; link icon on grid cards: `apps/calendar-web/src/grid/components/TimedEventCard.tsx`
- Backend: flag forwarded by `toCreateSubmitRequest`, created event re-read so the response carries the minted link: `packages/backend/src/common/services/sync-service/event-command.translation.ts`, `packages/backend/src/event/controllers/event.controller.ts`
- Sync: `createConference` on the create command, Google `conferenceData.createRequest`, Microsoft `isOnlineMeeting`: `packages/core/src/types/sync/command.contracts.ts`, `packages/sync/src/providers/google/google-event-writer.adapter.ts`, `packages/sync/src/providers/microsoft/microsoft-event-writer.adapter.ts`

## Booking (v1 / v1.10)

Product spec: [Compass Calendar Booking](../features/booking.md).

- Public URL: `/meet/:username`, confirmation `/meet/confirmed/:id`,
  cancel `/meet/cancel/:id` (guest SPA in `apps/booking-web`; host settings in
  calendar-web)
- Shared contracts: `packages/core/src/types/booking.contracts.ts`
- Slot engine: `packages/core/src/booking/compute-booking-slots.ts`
- Backend admin: `packages/backend/src/booking/controllers/booking.controller.ts`,
  `services/booking-page.service.ts`
- Backend public API: `packages/backend/src/booking/services/public-booking.service.ts`,
  `services/booking-readiness.ts`
- Booking operations and lifecycle telemetry: `packages/backend/src/booking/booking-operation.repository.ts`,
  `booking-lifecycle.analytics.ts`, `packages/core/src/types/booking-lifecycle.contracts.ts`
- Calendar port: `packages/backend/src/booking/services/calendar-booking.port.ts`,
  `services/calendar-booking.service.ts`
- Occupancy: `packages/sync/src/domain/occurrence-projection.ts`,
  `packages/sync/src/domain/busy-query.service.ts`,
  `POST /internal/availability/busy`
- Booking funnels: `apps/calendar-web/src/auth/posthog/booking-funnel.ts`,
  `apps/calendar-web/src/auth/posthog/track.ts`
- Host Settings: `apps/calendar-web/src/booking/BookingSettingsSection.tsx`,
  `apps/calendar-web/src/booking/setup/`, `BookingStatusHeader.tsx`,
  `BookingConnectionBanner.tsx`, `BookingBookabilityNotice.tsx`,
  `BookingWeeklyHoursEditor.tsx`, `weekly-hours.ts`, `useNewMeetingsNotice.ts`,
  `apps/calendar-web/src/components/Switch/Switch.tsx`
- Description flattening: `apps/calendar-web/src/components/DescriptionEditor/plain-text-description.ts`
- Sidebar discovery: `apps/calendar-web/src/components/Sidebar/MeetingPageNudge/`
- Public guest UI: `apps/booking-web/src/booking/` (for example
  `PublicBookingPage.tsx`, `PublicBookingMonthGrid.tsx`,
  `PublicBookingConfirmedPage.tsx`, `PublicBookingCancelPage.tsx`,
  `PublicBookingReschedulePage.tsx`)
- Guest web API client: `apps/booking-web/src/api/public-booking.api.ts`
- Host web API client: `apps/calendar-web/src/api/booking.api.ts`
- booking-web deployable: `apps/booking-web/Dockerfile`, `.github/workflows/deploy-staging-booking-web.yml`
- E2e: `e2e/booking/` (guest against booking-web), `e2e/accessibility/booking-a11y.spec.ts`,
  `e2e/booking/calendar-web-guest-meet.spec.ts`
- Meeting dashboard and alert evaluation:
  `packages/scripts/src/telemetry/meeting-dashboard.ts`
- Architecture: [Product Suite Boundaries](../architecture/product-suite-boundaries.md)

## Day / Week Views

- Day view route and content: `apps/calendar-web/src/views/Day/view`
- Day view header (includes sidebar toggle control): `apps/calendar-web/src/views/Day/components/Header/Header.tsx`
- Day keyboard shortcuts (thin key registration): `apps/calendar-web/src/views/Day/hooks/shortcuts/useDayViewShortcuts.ts`
- Week keyboard shortcuts (thin key registration): `apps/calendar-web/src/views/Week/hooks/shortcuts/useWeekViewShortcuts.ts`
- Week shortcut owner (draft create/nav/focus + bus): `apps/calendar-web/src/views/Week/hooks/shortcuts/useWeekShortcutOwner.ts`
- Shared grid edit/focus shortcuts: `apps/calendar-web/src/grid/shortcuts/useGridEventEditShortcuts.ts`, `focus-adjacent-grid-event.ts`
- Day column set when Google is connected (hides local Compass column): `apps/calendar-web/src/views/Day/components/Calendar/dayCalendarColumns.util.ts`
- All-day event color wash on day columns: `apps/calendar-web/src/grid/utils/allDayColumnTint.util.ts`
- Day view hooks: `apps/calendar-web/src/views/Day/hooks`
- Week view: `apps/calendar-web/src/views/Week`
- Responsive layout controller (auto-collapse on breakpoint crossings): `apps/calendar-web/src/components/AuthenticatedLayout/useResponsiveLayout.ts`
- Dedication dialog implementation (native `dialog` + hotkeys): `apps/calendar-web/src/views/Week/components/Dedication/Dedication.tsx`
- Dedication dialog mount points:
  - week view: `apps/calendar-web/src/views/Week/WeekView.tsx`
  - day view: `apps/calendar-web/src/views/Day/view/DayViewContent.tsx`

## Keyboard Shortcuts

Authoritative legend data and taught bindings live under
`apps/calendar-web/src/shortcuts`. View owners register keys; do not duplicate
labels outside the registry.

Product rules (hold-Mod discovery, "chip the field", typing always types):
[Shortcut Commandments](../frontend/shortcut-commandments.md).

- Registry (source of truth for `?` legend): `packages/core/src/shortcuts/shortcuts.registry.ts`, filtered per view by `apps/calendar-web/src/shortcuts/shortcuts.registry.ts`
- Taught bindings (handlers + Shortcut Showcase keycaps): `packages/core/src/shortcuts/keymap.ts`
- Sidebar next-shortcut selector: `apps/calendar-web/src/shortcuts/tips/selectShortcutHint.ts`
- What counts as a hint impression: `apps/calendar-web/src/shortcuts/tips/shortcut-telemetry.ts`
- Sidebar tip progress (demonstrated primitives): `apps/calendar-web/src/shortcuts/tips/shortcut-tips.progress.store.ts`
- Sidebar tip mute (`compass.shortcuts.tips-muted`): `apps/calendar-web/src/shortcuts/tips/shortcut-tips-muted.store.ts`, `useShortcutTipsCmdItems.ts`
- Global shell shortcuts (sidebar `]`, palette, settings, navigation): `apps/calendar-web/src/shortcuts/useGlobalShortcuts.ts`
- Event-jump chips (`F`): `apps/calendar-web/src/shortcuts/shift-hint/`
- Hide/show focused event (`x`): `apps/calendar-web/src/shortcuts/hide-event/useHideEventShortcut.ts`
- Palette pointer-hint store and grid bridge: `apps/calendar-web/src/shortcuts/keyboard-only/`
- Pointer intent (grid tracker, teach policy, chrome pulse): `apps/calendar-web/src/views/Week/pointer-intent/`, `apps/calendar-web/src/shortcuts/pointer-intent/`, `apps/calendar-web/src/shortcuts/context-menu/context-menu-pointer-hint.ts`; product rules in [Contextual Pointer Guidance](../frontend/contextual-pointer-guidance.md)
- Escape ownership (modals/form before lower handlers): `apps/calendar-web/src/shortcuts/escape-ownership.ts`
- App lock (suppress shortcuts while a modal owns the UI): `apps/calendar-web/src/shortcuts/app-lock.ts`
- Event title search in the command palette: `apps/calendar-web/src/events/queries/useEventSearch.ts`, `apps/calendar-web/src/components/CommandPalette/event-search.util.ts`
- Typed-date parser and go-to-date announcement: `parseUserDate` / `goToDateAnnouncement` in `apps/calendar-web/src/common/utils/datetime/web.date.util.ts`, `apps/calendar-web/src/shortcuts/go-to-date/useGoToDateShortcut.ts`
- Palette-teaches hint: `apps/calendar-web/src/components/CommandPalette/palette-shortcut-telemetry.ts`, `apps/calendar-web/src/components/CommandPalette/hooks/usePaletteLegendCmdItems.ts`
- Public printable `/shortcuts` catalog: `apps/calendar-web/src/components/ShortcutsPage/ShortcutsCatalogView.tsx` (snapshot in `apps/calendar-web/src/shortcuts/shortcuts-catalog.json`, updated by hand when the registry changes; stays off a new `import()` root)
- Shortcut level badge (sidebar footer, `LN`): `apps/calendar-web/src/shortcuts/level/` (pure level model + hidden-badge store), `apps/calendar-web/src/components/Sidebar/SidebarActions/ShortcutLevelBadge.tsx`; see [Shortcut Levels](../features/shortcut-levels.md)
- Mount point for global shortcuts and onboarding surface selection: `apps/calendar-web/src/components/RootShell/RootShell.tsx`, `onboarding-surface.ts`
- Acceptance runbook: [Shortcuts](../acceptance/shortcuts.md), [Onboarding](../acceptance/onboarding.md)

## Welcome, Showcase, And First-Event Handoff

Anonymous calendar onboarding (welcome modal with an opt-in practice link,
the shortcut practice game, first-event prompt) lives under
`apps/calendar-web/src/components/{WelcomeModal,ShortcutShowcase,FirstEventPrompt}`.
`WelcomeGuideModal` and `welcome.guide.store.ts` replay the guide for signed-in
users. `ConnectCalendarPromptGate` mounts the connect prompt only when it wins
the onboarding slot. Game pieces: `game.tasks.ts` (task queue, scoring
constants, seed board), `game.state.ts` (pure run reducer),
`practice.state.ts` (sandbox board), `GameHud.tsx` / `GameEndScreen.tsx` (HUD
and scoreboard), `GameSimOverlays.tsx` (simulated legend / page-jump / palette
overlays). The flow, its entry points, and the storage contract are documented
in [Frontend Runtime Flow](../frontend/frontend-runtime-flow.md#welcome-showcase-and-first-event-handoff).

## Sidebar

- Shared sidebar shell: `apps/calendar-web/src/components/Sidebar/Sidebar.tsx`
- Month picker: `apps/calendar-web/src/components/Sidebar/MonthPicker/MonthPicker.tsx`
  (week/day cursor math in `monthPickerCursor.ts` beside it)
- Shared account sync-status + CTA labels: `apps/calendar-web/src/components/Sidebar/CalendarList/useAccountHeaderStatus.ts`
- Account identity/sync indicator: `apps/calendar-web/src/components/Sidebar/CalendarList/CalendarListHeader.tsx`, `AccountSectionHeader.tsx`
- Sidebar actions and shortcuts overlay: `apps/calendar-web/src/components/Sidebar/SidebarActions/SidebarActions.tsx`, `apps/calendar-web/src/components/Sidebar/SidebarRefreshButton.tsx`, `apps/calendar-web/src/components/Sidebar/ShortcutsOverlay/ShortcutsOverlay.tsx`
- Week mount point: `apps/calendar-web/src/views/Week/WeekView.tsx`
- Day mount point: `apps/calendar-web/src/views/Day/view/DayViewContent.tsx`

## Offline Storage

- Offline data store singleton and readiness: `apps/calendar-web/src/common/storage/offline-data/offline-data.store.registry.ts`
- IndexedDB implementation: `apps/calendar-web/src/common/storage/offline-data/indexeddb-offline-data.store.ts`
- Legacy schema migration: `apps/calendar-web/src/common/storage/offline-data/legacy-primary-key.migration.ts`
- Data/external migrations: `apps/calendar-web/src/common/storage/migrations`
- Browser key-value state: `apps/calendar-web/src/common/storage/browser-key-value.store.ts`

## Sync And SSE

- SSE client: `apps/calendar-web/src/sse/client/sse.client.ts`
- SSE hooks: `apps/calendar-web/src/sse/hooks`
- Focus refresh (silent Sync catch-up on mount / long hide): `apps/calendar-web/src/sse/hooks/useSyncFocusRefresh.ts`
- Shared “visible after hidden” helper: `apps/calendar-web/src/common/hooks/useVisibleAfterHidden.ts`
- Google refresh coordinator: `apps/calendar-web/src/auth/google/state/google.sync.refresh.ts`
- SSE provider: `apps/calendar-web/src/sse/provider/SSEProvider.tsx`
- SSE transport constant + message union: `packages/core/src/constants/sse.constants.ts`, `packages/core/src/types/server-message.contracts.ts`
- Backend SSE server: `packages/backend/src/servers/sse/sse.server.ts`
- Events stream route: `packages/backend/src/events/events.routes.config.ts`
- Sync change-feed poller (backend → Sync): `packages/backend/src/servers/sse/sync-change-feed.bridge.ts`
- Sync invalidation → SSE message translation: `packages/backend/src/servers/sse/sync-invalidation.to-server-message.ts`
- Google revoked/pruned handling: `packages/backend/src/common/services/gcal/google-revoked.util.ts`
- Backend Sync client: `packages/backend/src/common/services/sync-service/`

### Standalone Sync Service (`packages/sync`)

Owns Google Calendar sync end to end (OAuth, webhooks, imports, jobs) —
see [Google Sync And SSE Flow](../features/google-sync-and-sse-flow.md) for
the full picture.

- Service entrypoint + internal routes: `packages/sync/src/app.ts`, `packages/sync/src/server/`
- Failed-job self-heal sweep: `packages/sync/src/domain/failed-job-requeue.service.ts` (wired from `packages/sync/src/app.ts`)
- Operator CLI for exhausted jobs: [CLI](./cli.md#manage-exhausted-sync-jobs)
- Diagnostics / retention / principal purge: `packages/sync/src/server/diagnostic.routes.ts`, `packages/sync/src/domain/connection-retention.service.ts`, `packages/sync/src/domain/principal-purge.service.ts`
- Sync DB backup/restore CLI: `packages/scripts/src/commands/sync-backup.ts`, `sync-restore.ts`

## Users / Metadata

- User queries/services: `packages/backend/src/user`
- User metadata service: `packages/backend/src/user/services/user-metadata.service.ts`
- Mobile waitlist gate (web-only external link): `apps/calendar-web/src/components/MobileGate/MobileGate.tsx`
- Meet app at `/meetings` and on phones (Meeting settings full screen): `apps/calendar-web/src/booking/MeetAppView.tsx`

## Billing And Trial

- Shared plan/price copy: `packages/core/src/constants/billing.constants.ts`
- Signup trial step gating and charge-date copy: `apps/calendar-web/src/billing/signup-trial.util.ts`
- Post-checkout celebration and one-time anonymous event migration: `apps/calendar-web/src/billing/complete-checkout-session.ts`
- Signup trial step UI: `apps/calendar-web/src/components/AuthModal/forms/StartTrialStep.tsx`, `apps/calendar-web/src/components/AuthModal/hooks/useAuthFormHandlers.ts`
- Server access + paid gate: `apps/calendar-web/src/billing/useAppAccess.ts`, `apps/calendar-web/src/billing/BillingGateModal.tsx`
- Embedded Checkout port (only `loadStripe` call) and lazy seam: `apps/calendar-web/src/billing/embedded-checkout/embedded-checkout.port.tsx`, `embedded-checkout.seam.ts`
- Shared writable Checkout panel (gate overlay): `apps/calendar-web/src/billing/EmbeddedCheckoutPanel.tsx`, `CheckoutOverlay.tsx`
- Gate checkout store: `apps/calendar-web/src/billing/checkout-panel.store.ts`
- Update-card store: `apps/calendar-web/src/billing/card-update.store.ts`
- Settings > Billing management: `apps/calendar-web/src/billing/PlanSection.tsx`
- Trial countdown + early upgrade: `apps/calendar-web/src/billing/TrialBadge.tsx`, `apps/calendar-web/src/billing/trialDaysLeft.ts`, `apps/calendar-web/src/billing/UpgradeConfirmation/`
- Backend billing: `packages/backend/src/billing`
- E2E trial step: `e2e/billing/signup-trial-step.spec.ts`
- Overview: [Billing And Trial](../features/billing.md)

## Environment And Infra

- Backend config parsing: `packages/backend/src/common/constants/config.constants.ts`
- Web env parsing: `apps/calendar-web/src/common/constants/env.constants.ts`
- Express middleware order: `packages/backend/src/servers/express/express.server.ts`
- Health endpoint route/controller/tests: `packages/backend/src/health/health.routes.config.ts`, `packages/backend/src/health/controllers/health.controller.ts`, `packages/backend/src/health/controllers/health.controller.db.test.ts`
- Self-host compose profile derivation (`selfhosted` / `sync` from `compass.yaml`): `self-host/config.sh` (sourced by `install.sh`, `install-manual.sh`, and `~/compass/compass`)

## CLI / Maintenance

- CLI entrypoint: `packages/scripts/src/cli.ts`
- Build commands: `packages/scripts/src/commands/build.backend.ts`, `build.sync.ts`
- Other CLI commands: see [CLI](./cli.md)

## Test Anchors

- Per-file test launchers: `packages/scripts/src/testing/test-mongo-env.ts` (Mongo packages), `packages/scripts/src/testing/test-parallel.ts` (core + web + fast tiers)
- Web injectable test seams (session, toast, Google auth): `apps/calendar-web/src/__tests__/helpers/web-test-seams.ts`
- Core test setup: `packages/core/src/__tests__`
- Web test setup: `apps/calendar-web/src/__tests__`
- Web mock server handlers: `apps/calendar-web/src/__tests__/__mocks__/server/mock.handlers.ts`
- Web test router helper: `apps/calendar-web/src/__tests__/utils/providers/createTestRouter.tsx`
- Backend test setup: `packages/backend/src/__tests__`
- E2E tests: `e2e`
