import { type FC, useMemo } from "react";
import {
  calendarGridSidebarModeHintsEligible,
  sidebarDatePickerHintEligible,
} from "@core/shortcuts/sidebar-hint-surface";
import {
  getAggregateSidebarSyncStatus,
  SSE_DEGRADED_STATUS,
} from "@web/auth/providers/connect.util";
import { useGoogleSyncRefreshSnapshot } from "@web/auth/providers/sync.refresh";
import { useConnectGoogle } from "@web/auth/providers/useConnectProvider";
import {
  selectSyncConnections,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { useShortcutWriteLocked } from "@web/billing/useBillingWriteLock";
import { SYNC_STATUS_VARIANT_CLASSNAME } from "@web/calendars/sync-status.types";
import { InlineSpinner } from "@web/components/InlineSpinner/InlineSpinner";
import { isCalendarGridPathname } from "@web/components/RootShell/isCalendarGridPathname";
import { useHasPendingEventMutations } from "@web/events/mutations/useEventPending";
import { EventPastePreviewIndicator } from "@web/events/paste-preview/EventPastePreviewIndicator";
import {
  selectDraftActivity,
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import { useEventPastePreviewStore } from "@web/events/stores/event-paste-preview.store";
import { EdgeFocusIndicator } from "@web/grid/shortcuts/EdgeFocusIndicator";
import {
  selectEdgeFocusActive,
  selectEdgeFocusAnnouncement,
  useEdgeFocusStore,
} from "@web/grid/shortcuts/edge-focus.store";
import { KeyboardPlaceIndicator } from "@web/grid/shortcuts/KeyboardPlaceIndicator";
import { settingsActions } from "@web/settings/settings.store";
import { QuickTimeIndicator } from "@web/shortcuts/quick-time/QuickTimeIndicator";
import { EventJumpIndicator } from "@web/shortcuts/shift-hint/EventJumpIndicator";
import {
  selectEventJumpActive,
  selectEventJumpAnnouncement,
  selectQuickTimeDigits,
  useEventJumpStore,
} from "@web/shortcuts/shift-hint/event-jump.store";
import { DatePickerContextualHint } from "@web/shortcuts/tips/DatePickerContextualHint";
import { useDatePickerHintStore } from "@web/shortcuts/tips/date-picker-hint.store";
import {
  selectEventFormFocusInside,
  useEventFormFocusStore,
} from "@web/shortcuts/tips/event-form-focus.store";
import { ShortcutTipIndicator } from "@web/shortcuts/tips/ShortcutTipIndicator";
import { ShortcutTipParts } from "@web/shortcuts/tips/ShortcutTipParts";
import { type ShortcutTipPart } from "@web/shortcuts/tips/shortcut-tips.data";
import { useShortcutHintContext } from "@web/shortcuts/tips/useShortcutHintContext";
import { useSseDegraded } from "@web/sse/hooks/useSseDegraded";
import { TimeTravelIndicator } from "@web/timezone/TimeTravelIndicator";
import { useTimeTravelZone } from "@web/timezone/time-travel.store";
import { EventFormFooterTips } from "@web/views/Forms/EventForm/SaveSection/EventFormFooterTips";

/**
 * Pinned status bar at the bottom of the sidebar, just above the actions bar.
 * Always occupies at least one line so nothing in the sidebar can shift when a
 * mutation goes in/out of flight, or an account's Google sync status changes -
 * that status used to render inline under each account's heading, where it
 * pushed the calendar rows below it up and down as accounts synced.
 *
 * Mode indicators, a view's own hint and problems that need the user
 * temporarily own the line; otherwise the bar always shows the next shortcut.
 * Routine work in flight (saving, syncing) never takes the line: a small
 * spinner at its edge says so, and opens Settings > Accounts, where the full
 * sentence fits.
 */
export const SidebarStatusBar: FC<{
  lifeThisWeekEligible?: boolean;
  viewHint?: readonly ShortcutTipPart[];
}> = ({ lifeThisWeekEligible, viewHint }) => {
  const pathname = window.location.pathname;
  const gridModeHintsEligible = calendarGridSidebarModeHintsEligible(pathname);
  const hint = useShortcutHintContext(lifeThisWeekEligible);
  const datePickerStack = useDatePickerHintStore((s) => s.stack);
  const datePickerHintActive = useMemo(
    () =>
      sidebarDatePickerHintEligible(
        pathname,
        datePickerStack.map((surface) => surface.id),
      ),
    [pathname, datePickerStack],
  );
  const writeLocked = useShortcutWriteLocked();
  const quickTimeDigits = useEventJumpStore(selectQuickTimeDigits);
  const isEventJump = useEventJumpStore(selectEventJumpActive);
  const eventJumpAnnouncement = useEventJumpStore(selectEventJumpAnnouncement);
  const showEventJump =
    gridModeHintsEligible && (isEventJump || Boolean(eventJumpAnnouncement));
  const isEdgeFocus = useEdgeFocusStore(selectEdgeFocusActive);
  const edgeFocusAnnouncement = useEdgeFocusStore(selectEdgeFocusAnnouncement);
  const showEdgeFocus =
    gridModeHintsEligible && (isEdgeFocus || Boolean(edgeFocusAnnouncement));
  const draftActivity = useDraftStore(selectDraftActivity);
  const isDraftFormOpen = useDraftStore(selectIsEventFormOpen);
  const formFocusInside = useEventFormFocusStore(selectEventFormFocusInside);
  const isKeyboardPlace =
    gridModeHintsEligible &&
    draftActivity === "keyboardPlace" &&
    !isDraftFormOpen;
  const pastePlacement = useEventPastePreviewStore((state) => state.placement);
  const pasteSchedule =
    gridModeHintsEligible && !isDraftFormOpen
      ? pastePlacement?.values.schedule
      : undefined;
  const timeTravelZone = useTimeTravelZone();
  const isTimeTraveling =
    isCalendarGridPathname(pathname) && timeTravelZone !== null;
  const isSaving = useHasPendingEventMutations();
  // The unscoped hook's `connection` is the primary connection (the one
  // whose own state matches the aggregate) - without it, an account's
  // routine incremental catch-up looks identical to a brand-new import: both
  // collapse to the aggregate "IMPORTING" state, and only the connection's
  // own lastHealthyAt tells getSidebarSyncStatus the account was already
  // established and should stay quiet.
  const { isConnecting, state } = useConnectGoogle();
  const connections = useUserMetadataStore(selectSyncConnections);
  const refreshSnapshot = useGoogleSyncRefreshSnapshot();
  const sseDegraded = useSseDegraded();
  const syncStatus = getAggregateSidebarSyncStatus({
    connections,
    isConnecting,
    state,
    refreshGaveUp: refreshSnapshot.gaveUp,
    refreshInFlight: refreshSnapshot.isRefreshing,
  });
  // sseDegraded only fills in when sync itself has nothing to say (a silent
  // "healthy" null) - a real reconnect/attention/importing status is always
  // more useful and must not be preempted by the live-updates warning.
  const syncOrLive = syncStatus ?? (sseDegraded ? SSE_DEGRADED_STATUS : null);

  // Saving and syncing resolve on their own, so they show as a spinner and
  // leave the line to the shortcut hints. Problems keep the full sentence.
  const busy = isSaving
    ? { variant: "syncing" as const, text: "Saving changes…" }
    : syncOrLive?.variant === "syncing"
      ? syncOrLive
      : null;
  const notice = syncOrLive?.variant === "syncing" ? null : syncOrLive;
  const text = notice?.text ?? "";

  // Highest-priority active indicator wins the bar; the next-shortcut hint
  // is the idle default. Operational status uses the settings button.
  // A half-typed time is the most transient state on the bar, and it lapses on
  // its own in well under a second, so it outranks every mode indicator.
  const showQuickTime = gridModeHintsEligible && Boolean(quickTimeDigits);
  const indicator = showQuickTime ? (
    <QuickTimeIndicator />
  ) : showEventJump ? (
    <EventJumpIndicator />
  ) : showEdgeFocus ? (
    <EdgeFocusIndicator />
  ) : isKeyboardPlace ? (
    <KeyboardPlaceIndicator />
  ) : datePickerHintActive ? (
    <DatePickerContextualHint />
  ) : isDraftFormOpen && formFocusInside ? (
    <EventFormFooterTips />
  ) : viewHint ? (
    <span
      aria-live="polite"
      className="block w-full text-pretty break-words text-center text-text-muted text-xs leading-5 opacity-80"
      role="status"
    >
      <ShortcutTipParts parts={viewHint} />
    </span>
  ) : !notice ? (
    isTimeTraveling ? (
      <TimeTravelIndicator />
    ) : hint ? (
      <ShortcutTipIndicator hint={hint} locked={writeLocked} />
    ) : null
  ) : null;

  return (
    <div
      className="relative flex min-h-6 shrink-0 items-center justify-center px-4 py-0.5"
      data-testid="sidebar-status-bar"
    >
      <EventPastePreviewIndicator
        schedule={showQuickTime ? undefined : pasteSchedule}
      />
      {!showQuickTime && pasteSchedule ? null : indicator ? (
        <div className="flex min-w-0 flex-1 items-center justify-center">
          {indicator}
        </div>
      ) : (
        <button
          aria-label={
            text ? `${text}. Open account settings` : "Open account settings"
          }
          className="c-focus-ring flex min-w-0 flex-1 items-center justify-center self-stretch rounded-xs"
          onClick={() => settingsActions.openSettings()}
          title={text || undefined}
          type="button"
        >
          <span
            aria-live="polite"
            className={`break-words text-center text-xs leading-5 ${notice ? SYNC_STATUS_VARIANT_CLASSNAME[notice.variant] : ""}`}
            role="status"
          >
            {text}
          </span>
        </button>
      )}
      {busy && (
        <button
          aria-label={`${busy.text} Open account settings`}
          className="c-focus-ring absolute top-1/2 right-0.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-full"
          onClick={() => settingsActions.openSettings()}
          title={busy.text}
          type="button"
        >
          <InlineSpinner ring="subtle" size="sm" />
        </button>
      )}
    </div>
  );
};
