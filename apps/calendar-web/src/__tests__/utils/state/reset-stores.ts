/**
 * Zustand stores (and other module-level singleton stores, e.g. the
 * repository-source cache) persist across test files within a worker, so
 * test isolation comes from resetting them between tests instead of building
 * a fresh store per render.
 */

import { resetAuthSessionStoreForTests } from "@web/auth/compass/session/auth-session.store";
import { setProviderSignInError } from "@web/auth/providers/authorization/provider-sign-in-error.store";
import { resetConnectAppleStoreForTests } from "@web/auth/providers/connect-apple.store";
import { resetMissingPermissionsStoreForTests } from "@web/auth/providers/missing-permissions.store";
import {
  initialUserMetadataState,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { resetAvailabilityStoreForTests } from "@web/availability/availability.store";
import { resetBillingGateAttentionForTests } from "@web/billing/billing-gate-attention";
import { resetBillingGateShownOnceForTests } from "@web/billing/billing-gate-shown-once";
import {
  initialCardUpdateState,
  useCardUpdateStore,
} from "@web/billing/card-update.store";
import {
  initialCheckoutPanelState,
  useCheckoutPanelStore,
} from "@web/billing/checkout-panel.store";
import { resetGuestRsvpNoticeForTests } from "@web/booking/useGuestRsvpNotice";
import { resetNewMeetingsNoticeForTests } from "@web/booking/useNewMeetingsNotice";
import { resetOnlyCalendarStoreForTests } from "@web/calendars/calendar-only.store";
import { resetCalendarVisibilityStoreForTests } from "@web/calendars/calendar-visibility.store";
import { resetCollapsedAccountsStoreForTests } from "@web/calendars/collapsed-accounts.store";
import { resetDefaultCalendarStoreForTests } from "@web/calendars/default-calendar.store";
import { resetPendingShellToastForTests } from "@web/common/utils/toast/pending-shell-toast";
import { bottomNoticeStackGateActions } from "@web/components/BottomNoticeStack/bottom-notice-stack-gate.store";
import { resetRecentCommandsStoreForTests } from "@web/components/CommandPalette/recent-commands.store";
import { resetConnectCalendarPromptStoreForTests } from "@web/components/ConnectCalendarPrompt/connect-calendar.store";
import { useFeedbackStore } from "@web/components/Feedback/feedback.store";
import {
  initialFirstEventPromptState,
  useFirstEventPromptStore,
} from "@web/components/FirstEventPrompt/first-event.store";
import { resetLocalModeConnectPromptStoreForTests } from "@web/components/LocalModeConnectPrompt/local-mode-connect.store";
import {
  initialShortcutShowcaseState,
  useShortcutShowcaseStore,
} from "@web/components/ShortcutShowcase/showcase.store";
import { upNextAvailabilityActions } from "@web/components/Sidebar/UpNextCard/up-next.availability.store";
import { useWelcomeGuideStore } from "@web/components/WelcomeModal/welcome.guide.store";
import { recurrenceScopeOpportunityActions } from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { resetEventRepositorySourceForTests } from "@web/events/repositories/event.repository.source.store";
import {
  initialDraftState,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  initialEventClipboardState,
  useEventClipboardStore,
} from "@web/events/stores/event-clipboard.store";
import {
  initialEventPastePreviewState,
  useEventPastePreviewStore,
} from "@web/events/stores/event-paste-preview.store";
import {
  initialUndoHistoryState,
  useUndoHistoryStore,
} from "@web/events/stores/undo.store";
import { initialViewState, useViewStore } from "@web/events/stores/view.store";
import { nowCueActions } from "@web/grid/now-cue/now-cue.store";
import {
  initialSettingsState,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useThemeStore } from "@web/settings/theme/theme.store";
import { resetContextMenuPointerHintForTests } from "@web/shortcuts/context-menu/context-menu-pointer-hint";
import {
  initialEditSequenceState,
  useEditSequenceStore,
} from "@web/shortcuts/edit-sequence/edit-sequence.store";
import { resetPointerHintPersistenceForTests } from "@web/shortcuts/keyboard-only/pointer-hint.storage";
import {
  initialPointerHintState,
  resetPointerHintTimerForTests,
  usePointerHintStore,
} from "@web/shortcuts/keyboard-only/pointer-hint.store";
import { resetShortcutLevelHiddenStoreForTests } from "@web/shortcuts/level/shortcut-level-hidden.store";
import {
  initialPageJumpHintState,
  usePageJumpHintStore,
} from "@web/shortcuts/page-jump/page-jump.store";
import {
  initialEventJumpState,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { resetDatePickerHintStoreForTests } from "@web/shortcuts/tips/date-picker-hint.store";
import { resetEventFormFocusStoreForTests } from "@web/shortcuts/tips/event-form-focus.store";
import { resetHintShortcutCelebrationTimerForTests } from "@web/shortcuts/tips/hint-shortcut-celebration.store";
import { resetShortcutUsageProfileStoreForTests } from "@web/shortcuts/tips/shortcut-personalization.storage";
import { resetShortcutTelemetryForTests } from "@web/shortcuts/tips/shortcut-telemetry";
import { resetShortcutHintProgressStoreForTests } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import { resetShortcutTipsMutedStoreForTests } from "@web/shortcuts/tips/shortcut-tips-muted.store";
import { resetVisibleShortcutHintStoreForTests } from "@web/shortcuts/tips/visible-shortcut-hint.store";
import { resetEffectiveTimeZoneStoreForTests } from "@web/timezone/effective-timezone.store";
import { resetTimeTravelStoreForTests } from "@web/timezone/time-travel.store";
import { useTimezoneDialogStore } from "@web/timezone/timezone-dialog.store";
import {
  initialEventFormCmdState,
  useEventFormCmdStore,
} from "@web/views/Forms/EventForm/event-form-cmd.store";
import { resetPointerIntentSessionForTests } from "@web/views/Week/pointer-intent/pointer-intent.session";

type StoreReset = () => void;

const storeResets: StoreReset[] = [
  () => useSettingsStore.setState(initialSettingsState, true),
  () => useViewStore.setState(initialViewState, true),
  () => useUserMetadataStore.setState(initialUserMetadataState, true),
  () => useDraftStore.setState(initialDraftState, true),
  resetAvailabilityStoreForTests,
  () => useEventFormCmdStore.setState(initialEventFormCmdState, true),
  () => useEventClipboardStore.setState(initialEventClipboardState, true),
  () => useEventPastePreviewStore.setState(initialEventPastePreviewState, true),
  () => useUndoHistoryStore.setState(initialUndoHistoryState, true),
  recurrenceScopeOpportunityActions.reset,
  resetEventRepositorySourceForTests,
  resetAuthSessionStoreForTests,
  // Storage itself is cleared by resetBrowserState() (test-lifecycle.ts)
  // before this runs; this just resyncs the module-singleton store to match.
  resetConnectAppleStoreForTests,
  resetMissingPermissionsStoreForTests,
  resetPendingShellToastForTests,
  resetCalendarVisibilityStoreForTests,
  resetOnlyCalendarStoreForTests,
  resetDefaultCalendarStoreForTests,
  resetEffectiveTimeZoneStoreForTests,
  resetTimeTravelStoreForTests,
  () =>
    useTimezoneDialogStore.setState({ isOpen: false, purpose: "pin" }, true),
  resetCollapsedAccountsStoreForTests,
  resetRecentCommandsStoreForTests,
  upNextAvailabilityActions.reset,
  bottomNoticeStackGateActions.resetForTests,
  () => useFeedbackStore.setState(useFeedbackStore.getInitialState(), true),
  () => useShortcutShowcaseStore.setState(initialShortcutShowcaseState, true),
  () => useFirstEventPromptStore.setState(initialFirstEventPromptState, true),
  resetConnectCalendarPromptStoreForTests,
  resetLocalModeConnectPromptStoreForTests,
  () =>
    useWelcomeGuideStore.setState(useWelcomeGuideStore.getInitialState(), true),
  () => useThemeStore.setState(useThemeStore.getInitialState(), true),
  () => useEditSequenceStore.setState(initialEditSequenceState, true),
  resetContextMenuPointerHintForTests,
  resetPointerHintPersistenceForTests,
  resetPointerHintTimerForTests,
  () => usePointerHintStore.setState(initialPointerHintState, true),
  nowCueActions.resetForTests,
  () => useEventJumpStore.setState(initialEventJumpState, true),
  () => usePageJumpHintStore.setState(initialPageJumpHintState, true),
  resetBillingGateAttentionForTests,
  resetBillingGateShownOnceForTests,
  resetNewMeetingsNoticeForTests,
  resetGuestRsvpNoticeForTests,
  () => useCheckoutPanelStore.setState(initialCheckoutPanelState, true),
  () => useCardUpdateStore.setState(initialCardUpdateState, true),
  resetShortcutHintProgressStoreForTests,
  resetHintShortcutCelebrationTimerForTests,
  resetDatePickerHintStoreForTests,
  resetVisibleShortcutHintStoreForTests,
  resetShortcutTipsMutedStoreForTests,
  resetEventFormFocusStoreForTests,
  resetShortcutTelemetryForTests,
  resetShortcutUsageProfileStoreForTests,
  resetShortcutLevelHiddenStoreForTests,
  resetPointerIntentSessionForTests,
  () => setProviderSignInError(null),
];

export function resetAllStores() {
  for (const reset of storeResets) {
    reset();
  }
}
