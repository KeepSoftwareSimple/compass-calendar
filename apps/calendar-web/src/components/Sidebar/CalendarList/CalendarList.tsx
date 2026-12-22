import { type FC, useCallback, useMemo } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import { normalizeEmail } from "@core/util/email.util";
import { shouldShowContextualLoadError } from "@web/api/util/api.util";
import { useSession } from "@web/auth/compass/session/useSession";
import { useUser } from "@web/auth/compass/user/hooks/useUser";
import { useAvailableConnectProviders } from "@web/auth/providers/useAvailableConnectProviders";
import {
  selectSyncConnections,
  useUserMetadataStore,
} from "@web/auth/state/user-metadata.store";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import {
  accountKey,
  accountLabel,
  compareCalendars,
  emailsSharedAcrossProviders,
  groupCalendarsByAccount,
} from "@web/calendars/calendar.util";
import { useOnlyCalendar } from "@web/calendars/calendar-only.store";
import {
  accountCalendarListId,
  useCollapsedAccountKeys,
} from "@web/calendars/collapsed-accounts.store";
import { useCalendarVisibility } from "@web/calendars/useCalendarVisibility";
import { useConnectedAccountEmails } from "@web/calendars/useDefaultTargetCalendar";
import { CalendarDigitListSection } from "@web/components/Sidebar/CalendarList/CalendarDigitListSection";
import {
  CalendarRow,
  calendarRowDisplayName,
} from "@web/components/Sidebar/CalendarList/CalendarRow";
import { useCalendarDigitPick } from "@web/components/Sidebar/CalendarList/useCalendarDigitPick";
import { useCalendarOnlyShortcut } from "@web/components/Sidebar/CalendarList/useCalendarOnlyShortcut";
import { PICK_KEY_LABELS } from "@web/shortcuts/digit-pick.util";
import {
  calendarAccountJumpId,
  pageJumpAttrs,
} from "@web/shortcuts/page-jump/page-jump.targets";
import { AccountSectionHeader } from "./AccountSectionHeader";
import { AnonymousCalendarRow } from "./AnonymousCalendarRow";
import { CalendarListHeader } from "./CalendarListHeader";
import { GuestConnectCalendarCta } from "./GuestConnectCalendarCta";
import { useCalendarListHeight } from "./useCalendarListHeight";

export const CalendarList: FC = () => {
  const { authenticated } = useSession();
  const { email } = useUser();
  const availableProviders = useAvailableConnectProviders();
  const connections = useUserMetadataStore(selectSyncConnections);
  const { data, error, isPending, isError, refetch } = useCalendarsQuery();
  const {
    toggleCalendarVisibility,
    toggleOnlyCalendarVisibility,
    announcement,
  } = useCalendarVisibility();
  const onlyCalendarId = useOnlyCalendar()?.calendarId;
  const accountEmailOrder = useConnectedAccountEmails();
  const collapsedKeys = useCollapsedAccountKeys();
  const { skeletonHeight, measureRef } = useCalendarListHeight();

  const isAnonymous = !authenticated;
  // CalendarListHeader renders a working connect button under exactly this
  // condition, so the empty-state text below would only restate the problem
  // directly beneath the control that solves it.
  const showConnectCta =
    authenticated && connections.length === 0 && availableProviders.length > 0;
  // Session expiry already opens the login modal — don't also show
  // "Couldn't load calendars" / Retry (or a false empty-list story) for it.
  const showCalendarsLoadError = shouldShowContextualLoadError(
    isError,
    error,
    data !== undefined,
  );
  const hideCalendarsBody = isPending || (isError && !showCalendarsLoadError);

  // Re-groups on every calendar-visibility/collapse toggle otherwise, since
  // those live in sibling external stores this component also subscribes to.
  const calendars = useMemo(
    () =>
      (data ?? [])
        .filter((calendar) => calendar.isActive)
        .sort(compareCalendars(accountEmailOrder)),
    [data, accountEmailOrder],
  );
  const { groups, ungrouped } = useMemo(
    () => groupCalendarsByAccount(calendars, connections, email),
    [calendars, connections, email],
  );
  const sharedEmails = emailsSharedAcrossProviders(groups);

  const handleToggle = useCallback(
    (calendar: Calendar, displayName: string) => {
      toggleCalendarVisibility(calendar.id, !calendar.isVisible, displayName);
    },
    [toggleCalendarVisibility],
  );

  // "Only" needs something to hide: a lone calendar gets no button or key.
  const handleToggleOnly =
    calendars.length > 1
      ? (calendar: Calendar, displayName: string) =>
          toggleOnlyCalendarVisibility(calendar.id, displayName)
      : undefined;

  const rowDisplayName = (calendar: Calendar) =>
    calendar.provider === "local"
      ? calendar.name
      : calendarRowDisplayName(calendar);

  // Shift+digit numbers every listed row top to bottom across accounts, so
  // one key always means one calendar.
  const onlyOrder = isAnonymous
    ? []
    : [
        ...groups.flatMap((group) =>
          collapsedKeys.has(accountKey(group)) ? [] : group.calendars,
        ),
        ...ungrouped,
      ];
  const onlyKeyFor = (calendar: Calendar) =>
    PICK_KEY_LABELS[onlyOrder.indexOf(calendar)];
  const { areOnlyKeysVisible } = useCalendarOnlyShortcut({
    calendars: onlyOrder,
    enabled: handleToggleOnly !== undefined && !hideCalendarsBody,
    onPick: (calendar) =>
      handleToggleOnly?.(calendar, rowDisplayName(calendar)),
  });

  // No connected accounts: the single "Calendar list" page-jump target is
  // this outer section. Digit pick lives here so Mod+digit then 1..9 still
  // toggles after landing on that heading.
  const standaloneCalendars =
    groups.length === 0 && !isAnonymous ? ungrouped : [];
  const standalonePick = useCalendarDigitPick({
    calendars: standaloneCalendars,
    onPick: (calendar) => handleToggle(calendar, rowDisplayName(calendar)),
  });

  return (
    <section
      aria-label="Calendars"
      {...(groups.length === 0 ? pageJumpAttrs("calendars") : {})}
      {...(standaloneCalendars.length > 0 ? standalonePick.sectionProps : {})}
    >
      {/* Every connected account carries its own heading below, so the generic
          banner is only for users who have none yet and are signed in. Anonymous
          users get a single calendar row instead. Showing it alongside account
          sections would duplicate one section's status under a second, unlabeled
          heading with no way to tell them apart. */}
      {groups.length === 0 && !isAnonymous && <CalendarListHeader />}
      {isAnonymous && <GuestConnectCalendarCta />}

      {hideCalendarsBody ? (
        showConnectCta ? null : (
          // Holds the list's last height while calendars load, so the notices
          // below it don't jump when the rows arrive.
          <div
            aria-hidden
            className="animate-pulse rounded bg-surface/50"
            data-testid="calendar-list-skeleton"
            style={{ height: skeletonHeight }}
          />
        )
      ) : showCalendarsLoadError ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <p className="text-error">Couldn't load calendars.</p>
          <button
            className="c-focus-ring rounded-xs px-1.5 py-0.5 text-accent hover:brightness-110"
            onClick={() => void refetch()}
            type="button"
          >
            Retry
          </button>
        </div>
      ) : calendars.length === 0 && groups.length === 0 ? (
        showConnectCta ? null : (
          <p className="text-text-muted text-xs" ref={measureRef}>
            No calendars yet.
          </p>
        )
      ) : (
        <div className="flex flex-col gap-3" ref={measureRef}>
          {groups.map((group) => {
            const key = accountKey(group);
            const collapsed = collapsedKeys.has(key);
            const rows = collapsed ? [] : group.calendars;

            return (
              <CalendarDigitListSection
                aria-label={`Calendars for ${accountLabel(group)}`}
                calendars={rows}
                key={key}
                listId={collapsed ? undefined : accountCalendarListId(key)}
                onlyCalendarId={onlyCalendarId}
                onlyKeyFor={onlyKeyFor}
                onToggle={handleToggle}
                onToggleOnly={handleToggleOnly}
                showOnlyKeys={areOnlyKeysVisible}
                {...pageJumpAttrs(calendarAccountJumpId(key))}
              >
                <AccountSectionHeader
                  account={group}
                  connection={group.connection}
                  showProviderOnHover={sharedEmails.has(
                    normalizeEmail(group.accountEmail),
                  )}
                />
              </CalendarDigitListSection>
            );
          })}
          {ungrouped.length > 0 ? (
            groups.length > 0 && email ? (
              <CalendarDigitListSection
                aria-label={`Calendars for ${email}`}
                calendars={ungrouped}
                onlyCalendarId={onlyCalendarId}
                onlyKeyFor={onlyKeyFor}
                onToggle={handleToggle}
                onToggleOnly={handleToggleOnly}
                showOnlyKeys={areOnlyKeysVisible}
              >
                <div className="mb-1.5">
                  <h2 className="mb-0.5 font-semibold text-sm leading-none">
                    <span
                      className="min-w-0 truncate text-text-muted"
                      translate="no"
                    >
                      {email}
                    </span>
                  </h2>
                </div>
              </CalendarDigitListSection>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {ungrouped.map((calendar, index) =>
                  isAnonymous ? (
                    <AnonymousCalendarRow
                      calendar={calendar}
                      key={calendar.id}
                    />
                  ) : (
                    <CalendarRow
                      calendar={calendar}
                      isOnly={calendar.id === onlyCalendarId}
                      key={calendar.id}
                      label={
                        calendar.provider === "local"
                          ? calendar.name
                          : undefined
                      }
                      onlyKey={onlyKeyFor(calendar)}
                      onToggle={handleToggle}
                      onToggleOnly={handleToggleOnly}
                      pickKey={standalonePick.pickKeyFor(index)}
                      showOnlyKey={areOnlyKeysVisible}
                    />
                  ),
                )}
              </ul>
            )
          ) : null}
        </div>
      )}

      <span aria-live="polite" className="sr-only" role="status">
        {announcement}
      </span>
    </section>
  );
};
