import {
  FloatingOverlay,
  FloatingPortal,
  useDismiss,
  useFloating,
  useInteractions,
  useListNavigation,
  useRole,
} from "@floating-ui/react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowCounterClockwise";
import { CalendarBlankIcon } from "@phosphor-icons/react/dist/csr/CalendarBlank";
import { CalendarCheckIcon } from "@phosphor-icons/react/dist/csr/CalendarCheck";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { YEAR_MONTH_DAY_FORMAT } from "@core/constants/date.constants";
import {
  EVENT_TITLE_SEARCH_PALETTE_LIMIT,
  eventTitle,
} from "@core/event/search-events-by-title";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import dayjs from "@core/util/date/dayjs";
import { startPickingAvailability } from "@web/availability/copy-availability";
import { promptShortcutUpgrade } from "@web/billing/prompt-shortcut-upgrade";
import { useShortcutWriteLockedAtIntent } from "@web/billing/useBillingWriteLock";
import { Z_INDEX_MODAL } from "@web/common/constants/web.constants";
import { goToDateAnnouncement } from "@web/common/utils/datetime/web.date.util";
import {
  eventCommandPaletteItems,
  TOGGLE_ALLDAY_ROW_ITEM_ID,
} from "@web/components/CommandPalette/event.cmd.constants";
import { HighlightedLabel } from "@web/components/CommandPalette/HighlightedLabel";
import { useAuthCmdItems } from "@web/components/CommandPalette/hooks/useAuthCmdItems";
import { useDemoEventsCmdItems } from "@web/components/CommandPalette/hooks/useDemoEventsCmdItems";
import { useDiscountCodeCmdItems } from "@web/components/CommandPalette/hooks/useDiscountCodeCmdItems";
import { useEventFormCmdItems } from "@web/components/CommandPalette/hooks/useEventFormCmdItems";
import { useLogoutCmdItems } from "@web/components/CommandPalette/hooks/useLogoutCmdItems";
import {
  MEETING_PAGE_PENDING_CMD_IDS,
  useMeetingPageCmdItems,
} from "@web/components/CommandPalette/hooks/useMeetingPageCmdItems";
import { usePaletteLegendCmdItems } from "@web/components/CommandPalette/hooks/usePaletteLegendCmdItems";
import { useReferralCmdItems } from "@web/components/CommandPalette/hooks/useReferralCmdItems";
import { useShortcutTipsCmdItems } from "@web/components/CommandPalette/hooks/useShortcutTipsCmdItems";
import { useShowAccountsCmdItems } from "@web/components/CommandPalette/hooks/useShowAccountsCmdItems";
import {
  BILLING_PENDING_CMD_IDS,
  useShowBillingCmdItems,
} from "@web/components/CommandPalette/hooks/useShowBillingCmdItems";
import { useShowBookingCmdItems } from "@web/components/CommandPalette/hooks/useShowBookingCmdItems";
import { useThemeCmdItems } from "@web/components/CommandPalette/hooks/useThemeCmdItems";
import {
  SUBSCRIBE_PENDING_CMD_ID,
  useUpgradeCmdItems,
} from "@web/components/CommandPalette/hooks/useUpgradeCmdItems";
import {
  DESKTOP_QUICK_ADD_PALETTE_PLACEHOLDER,
  getMoreCommandPaletteSections,
} from "@web/components/CommandPalette/more.cmd.constants";
import {
  GO_TO_DATE_ITEM_ID,
  getGoToDateCommandItem,
  getNavigationCommandItems,
} from "@web/components/CommandPalette/navigation.cmd.constants";
import {
  pulsePaletteTaughtShortcut,
  withPaletteShortcut,
} from "@web/components/CommandPalette/palette-shortcut-telemetry";
import {
  recordRecentCommand,
  useRecentCommandIds,
} from "@web/components/CommandPalette/recent-commands.store";
import { InlineSpinner } from "@web/components/InlineSpinner/InlineSpinner";
import { shortcutShowcaseActions } from "@web/components/ShortcutShowcase/showcase.store";
import { ShortcutKeys } from "@web/components/Shortcuts/ShortcutKeys";
import { type EventMutationDependencies } from "@web/events/mutations/useEventMutations";
import { useUndoRedo } from "@web/events/mutations/useUndoRedo";
import { useEventSearch } from "@web/events/queries/useEventSearch";
import { useNotificationCmdItems } from "@web/notifications/useNotificationCmdItems";
import {
  selectIsCmdPaletteCreateMode,
  selectIsCmdPaletteOpen,
  settingsActions,
  useSettingsStore,
} from "@web/settings/settings.store";
import { useAppLockReason } from "@web/shortcuts/app-lock";
import { eventJumpActions } from "@web/shortcuts/shift-hint/event-jump.store";
import { type ViewName } from "@web/shortcuts/shortcuts.constants";
import {
  recordHandledShortcutInvocation,
  recordShortcutUnavailableAttempt,
} from "@web/shortcuts/tips/shortcut-telemetry";
import { useCalendarViewNavigation } from "@web/shortcuts/useCalendarViewNavigation";
import { useTimezoneCmdItems } from "@web/timezone/useTimezoneCmdItems";
import { weekViewDateString } from "@web/views/Week/util/week-window.util";
import { filterSections, getLabelMatchRanges } from "./command-palette.search";
import { type CommandItem, type CommandSection } from "./command-palette.types";
import {
  eventSearchDateString,
  eventSearchDetail,
  paletteEventRoute,
  startFocusEventCard,
} from "./event-search.util";

const SECTION_HEADING_CLASS_NAME =
  "px-3 pt-2 pb-1 font-semibold text-text text-xs uppercase tracking-wide";

/** Loaded command id to the placeholder shown in its slot while it loads. */
const PENDING_CMD_ID_BY_LOADED_ID: Readonly<Record<string, string>> = {
  ...MEETING_PAGE_PENDING_CMD_IDS,
  ...BILLING_PENDING_CMD_IDS,
  "subscribe-now": SUBSCRIBE_PENDING_CMD_ID,
};

const RECENT_SECTION_ID = "recent";
const MAX_RECENT_ITEMS = 3;

interface CommandPaletteProps {
  currentView: ViewName;
  onGoToToday: () => void;
  onGoToCalendarDate?: (date: string) => void;
  onShowShortcuts: () => void;
  onShowWelcomeGuide?: () => void;
  placeholder: string;
  mutationDependencies?: EventMutationDependencies;
}

interface CommandPaletteContentProps {
  currentView: ViewName;
  placeholder: string;
  sections: CommandSection[];
  onGoToCalendarDate?: (date: string) => void;
}

/** Mounted only while open so search/activeIndex reset on every reopen. */
const CommandPaletteContent = ({
  currentView,
  placeholder,
  sections,
  onGoToCalendarDate,
}: CommandPaletteContentProps) => {
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState<number | null>(0);
  const listRef = useRef<Array<HTMLElement | null>>([]);

  // Entrance-only fade/scale via `@starting-style`. Close unmounts immediately
  // from the store; an exit animation would need delayed-unmount.

  // Focus the search input the moment it mounts (commit phase, like the
  // autoFocus attribute — but without tripping the a11y lint). Stable identity
  // keeps it from re-firing on every keystroke re-render.
  const focusInputOnMount = useCallback((node: HTMLInputElement | null) => {
    node?.focus();
  }, []);

  const close = () => settingsActions.closeCmdPalette();
  const navigate = useNavigate();
  const eventSearch = useEventSearch(search);
  const navigateToDate = (dateString: string, after?: () => void) => {
    void Promise.resolve(
      navigate({
        to: paletteEventRoute(currentView),
        params: {
          dateString:
            currentView === "day" || currentView === "month"
              ? dateString
              : weekViewDateString(dayjs(dateString)),
        },
      }),
    ).then(after);
  };

  const { refs, context } = useFloating({
    open: true,
    onOpenChange: (nextOpen) => {
      if (!nextOpen) close();
    },
  });

  const trimmedSearch = search.trim();
  // The Recent section only makes sense as a landing state — once the user
  // is typing, filterSections would keep a recent item alongside its normal
  // section entry (same id, same label) whenever it happens to match,
  // producing a visible duplicate row. Drop it before filtering instead.
  const sectionsToFilter = trimmedSearch
    ? sections.filter((section) => section.id !== RECENT_SECTION_ID)
    : sections;
  const commandSections = filterSections(sectionsToFilter, search);
  const eventItems: CommandItem[] = (eventSearch.data ?? [])
    .slice(0, EVENT_TITLE_SEARCH_PALETTE_LIMIT)
    .map((event) => ({
      id: `event-search:${event.id}`,
      label: eventTitle(event) || "Untitled",
      detail: eventSearchDetail(event),
      icon: CalendarBlankIcon,
      badge: event.recurrence.kind !== "single" ? "Repeats" : undefined,
      onClick: () => {
        const eventId = event.id;
        recordHandledShortcutInvocation("focus-find-event");
        navigateToDate(eventSearchDateString(event), () => {
          startFocusEventCard(eventId);
        });
      },
    }));
  const eventSection: CommandSection[] =
    eventItems.length > 0
      ? [{ id: "events", heading: "Events", items: eventItems }]
      : [];
  const goToDateItem = getGoToDateCommandItem(search, dayjs(), (date) => {
    const dateString = date.format(YEAR_MONTH_DAY_FORMAT);
    if (onGoToCalendarDate) {
      onGoToCalendarDate(dateString);
      return;
    }
    navigateToDate(dateString, () => {
      eventJumpActions.setActiveDayKeys(
        [dateString],
        goToDateAnnouncement(date, currentView),
      );
    });
  });
  const goToDateSection: CommandSection[] = goToDateItem
    ? [{ id: "go-to-date", heading: "", items: [goToDateItem] }]
    : [];
  const filteredSections = [
    ...goToDateSection,
    ...commandSections,
    ...eventSection,
  ];
  const flatItems = filteredSections.flatMap((section) => section.items);
  const disabledIndices = flatItems.reduce<number[]>((acc, item, index) => {
    if (item.disabled) acc.push(index);
    return acc;
  }, []);
  const resultCount = flatItems.length;
  const noResultsText = `No results for “${search}”`;
  const searchingText = `Searching for “${search}”`;
  const isSearching = eventSearch.isSearching;
  const showSearchStatus = isSearching && eventItems.length === 0;
  const liveRegionText = !trimmedSearch
    ? ""
    : resultCount === 0
      ? isSearching
        ? ""
        : noResultsText
      : `${resultCount} result${resultCount === 1 ? "" : "s"}`;

  // Invoke onClick directly so Enter activation does not rely on synthetic clicks.
  const activateItem = (item: CommandItem) => {
    if (item.disabled) return;
    recordRecentCommand(item.id);
    const shortcut = item.shortcut;
    item.onClick?.();
    close();
    pulsePaletteTaughtShortcut(shortcut);
  };

  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "listbox" });
  const listNav = useListNavigation(context, {
    listRef,
    activeIndex,
    onNavigate: setActiveIndex,
    virtual: true,
    loop: true,
    disabledIndices,
  });
  const { getReferenceProps, getItemProps } = useInteractions([
    dismiss,
    role,
    listNav,
  ]);

  let itemIndex = -1;

  return (
    <FloatingPortal>
      <FloatingOverlay
        lockScroll
        className="flex justify-center bg-background/85 opacity-100 starting:opacity-0 backdrop-blur-sm transition-opacity duration-200 ease-out motion-reduce:transition-none"
        style={{ zIndex: Z_INDEX_MODAL }}
      >
        {/* No FloatingFocusManager: virtual list navigation keeps real focus in
            the search input, so a focus trap would only fight it. We focus the
            input on open via the focusInputOnMount callback ref above. */}
        <div
          ref={refs.setFloating}
          className="mt-[15vh] h-fit w-[760px] max-w-[90vw] scale-100 starting:scale-95 overflow-clip rounded-md border border-border-strong bg-surface opacity-100 starting:opacity-0 shadow-retro transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none"
        >
          <input
            {...getReferenceProps({
              onKeyDown(event) {
                if (event.key === "Enter" && activeIndex != null) {
                  event.preventDefault();
                  const item = flatItems[activeIndex];
                  if (item) activateItem(item);
                }
              },
            })}
            ref={focusInputOnMount}
            type="text"
            value={search}
            placeholder={placeholder}
            aria-label="Command palette search"
            className="w-full border-border border-b bg-transparent px-4 py-3 text-text outline-none placeholder:text-text-muted focus-visible:border-accent"
            onChange={(event) => {
              setSearch(event.target.value);
              setActiveIndex(0);
            }}
          />

          {/* Visually hidden — announces result count changes to screen
              reader users, who otherwise get no feedback that typing
              changed what's showing. Wording matches the visible
              zero-results message below rather than diverging from it. */}
          <span aria-live="polite" className="sr-only" role="status">
            {liveRegionText}
          </span>

          <div className="max-h-[50vh] overflow-y-auto p-2">
            {filteredSections.length === 0 && !showSearchStatus ? (
              <div className="px-3 py-2 text-text">{noResultsText}</div>
            ) : (
              <>
                {filteredSections.map((section) => (
                  <div key={section.id} className="mb-1">
                    {section.heading ? (
                      <div className={SECTION_HEADING_CLASS_NAME}>
                        {section.heading}
                      </div>
                    ) : null}
                    {section.items.map((item) => {
                      itemIndex += 1;
                      const index = itemIndex;
                      const isActive = activeIndex === index;
                      const rowClassName = `flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-text-muted ${
                        isActive
                          ? "bg-surface-overlay ring-1 ring-accent ring-inset"
                          : ""
                      } ${item.disabled ? "cursor-default opacity-50" : ""}`;

                      const content = (
                        <>
                          <item.icon size={18} />
                          <span className="min-w-0 flex-1 truncate">
                            {trimmedSearch &&
                            !item.detail &&
                            item.id !== GO_TO_DATE_ITEM_ID ? (
                              <HighlightedLabel
                                label={item.label}
                                ranges={getLabelMatchRanges(item.label, search)}
                              />
                            ) : (
                              item.label
                            )}
                          </span>
                          {item.detail && (
                            <>
                              {" "}
                              <span className="shrink-0 text-text-muted text-xs">
                                {item.detail}
                              </span>
                            </>
                          )}
                          {item.badge && (
                            <>
                              {" "}
                              <span className="ml-auto shrink-0 rounded border border-border px-1.5 text-text-muted text-xs">
                                {item.badge}
                              </span>
                            </>
                          )}
                          {item.shortcut && (
                            <ShortcutKeys
                              className={`shrink-0 ${item.badge ? "" : "ml-auto"}`}
                              keys={item.shortcut}
                            />
                          )}
                        </>
                      );

                      return (
                        <button
                          key={item.id}
                          {...getItemProps({
                            ref(node: HTMLElement | null) {
                              listRef.current[index] = node;
                            },
                            onPointerMove() {
                              if (item.disabled || isActive) return;
                              setActiveIndex(index);
                            },
                            onClick() {
                              activateItem(item);
                            },
                          })}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={isActive}
                          disabled={item.disabled}
                          className={rowClassName}
                        >
                          {content}
                        </button>
                      );
                    })}
                  </div>
                ))}
                {/* Holds the first event row's slot while titles search, so
                  results land where the status was and the command rows
                  above never move. */}
                {showSearchStatus ? (
                  <div className="mb-1">
                    <div className={SECTION_HEADING_CLASS_NAME}>Events</div>
                    <div
                      aria-busy="true"
                      className="flex min-h-[2.5rem] items-center gap-2 px-3 py-2 text-text-muted"
                    >
                      <InlineSpinner label="Searching events" />
                      {searchingText}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-4 border-border border-t px-4 py-1.5 text-text-muted text-xs">
            <span className="inline-flex items-center gap-1.5">
              <ShortcutKeys keys={["ArrowUp", "ArrowDown"]} />
              Navigate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShortcutKeys keys="Enter" />
              Select
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShortcutKeys keys="Esc" />
              Close
            </span>
          </div>
        </div>
      </FloatingOverlay>
    </FloatingPortal>
  );
};

export const CommandPalette = ({
  currentView,
  onGoToToday,
  onGoToCalendarDate,
  onShowShortcuts,
  onShowWelcomeGuide,
  placeholder,
  mutationDependencies,
}: CommandPaletteProps) => {
  const navigateToCalendarView = useCalendarViewNavigation();
  const open = useSettingsStore(selectIsCmdPaletteOpen);
  const createMode = useSettingsStore(selectIsCmdPaletteCreateMode);
  const palettePlaceholder = createMode
    ? DESKTOP_QUICK_ADD_PALETTE_PLACEHOLDER
    : placeholder;
  useAppLockReason("commandPalette", open);
  const writeLocked = useShortcutWriteLockedAtIntent();
  const availableEventItems =
    currentView === "month"
      ? eventCommandPaletteItems.filter(
          (item) => item.id !== TOGGLE_ALLDAY_ROW_ITEM_ID,
        )
      : eventCommandPaletteItems;
  const eventItems = writeLocked
    ? availableEventItems.map((item) =>
        item.id === TOGGLE_ALLDAY_ROW_ITEM_ID
          ? item
          : {
              ...item,
              badge: "Premium",
              onClick: () => {
                if (item.id === "create-event") {
                  recordShortcutUnavailableAttempt(
                    "create-event",
                    "billing_locked",
                    { invocationMethod: "click" },
                  );
                }
                promptShortcutUpgrade({
                  featureArea: "event_creation",
                  actionId: "calendar.create_timed_event",
                  source: "command_palette",
                });
              },
            },
      )
    : availableEventItems;
  const demoEventsCmdItems = useDemoEventsCmdItems();
  const authCmdItems = useAuthCmdItems();
  const showAccountsCmdItems = useShowAccountsCmdItems();
  const showBillingCmdItems = useShowBillingCmdItems();
  const discountCodeCmdItems = useDiscountCodeCmdItems();
  const referralCmdItems = useReferralCmdItems();
  const showBookingCmdItems = useShowBookingCmdItems();
  const meetingPageCmdItems = useMeetingPageCmdItems(open);
  const logoutCmdItems = useLogoutCmdItems();
  const themeCmdItems = useThemeCmdItems();
  const upgradeCmdItems = useUpgradeCmdItems();
  const timezoneCmdItems = useTimezoneCmdItems();
  const notificationCmdItems = useNotificationCmdItems();
  const legendCmdItems = usePaletteLegendCmdItems();
  const shortcutTipsCmdItems = useShortcutTipsCmdItems();
  const eventFormCmdItems = useEventFormCmdItems();
  const { undo, redo, canUndo, canRedo } = useUndoRedo(mutationDependencies);
  const recentCommandIds = useRecentCommandIds();

  const sections: CommandSection[] = [
    ...(eventFormCmdItems.length > 0
      ? [
          {
            id: "event-form",
            heading: "Event form",
            items: eventFormCmdItems,
          } satisfies CommandSection,
        ]
      : []),
    {
      id: "navigation",
      heading: "Navigation",
      items: [
        ...getNavigationCommandItems({
          currentView,
          onGoToToday,
          onNavigateToView: (viewName) => {
            void navigateToCalendarView(viewName);
          },
          onShowShortcuts,
          onPracticeShortcuts: () => shortcutShowcaseActions.replay(),
          onShowWelcomeGuide,
        }),
        ...shortcutTipsCmdItems,
        ...legendCmdItems,
      ],
    },
    {
      id: "general",
      heading: "Common Actions",
      items: [
        ...eventItems,
        ...(currentView === "month"
          ? []
          : [
              {
                id: "share-availability",
                label: "Share availability",
                icon: CalendarCheckIcon,
                shortcut: [
                  ...APP_SHORTCUT_BINDINGS.otherShareAvailability.keycaps,
                ],
                keywords: ["availability", "times", "free", "offer", "slots"],
                onClick: withPaletteShortcut("other-share-availability", () =>
                  startPickingAvailability("palette"),
                ),
              },
            ]),
        ...demoEventsCmdItems,
        {
          id: "undo-last-change",
          label: "Undo last change",
          icon: ArrowCounterClockwiseIcon,
          shortcut: ["Mod", "Z"],
          keywords: ["revert", "back", "history"],
          disabled: !canUndo,
          // Defer so the palette unmounts before undo's refocusEventElement
          // starts hunting for the restored event element.
          onClick: () => queueMicrotask(undo),
        },
        {
          id: "redo-last-change",
          label: "Redo last change",
          icon: ArrowClockwiseIcon,
          shortcut: ["Mod", "Shift", "Z"],
          keywords: ["forward", "history", "repeat"],
          disabled: !canRedo,
          onClick: () => queueMicrotask(redo),
        },
      ],
    },
    {
      id: "appearance",
      heading: "Appearance",
      items: themeCmdItems,
    },
    {
      id: "settings",
      heading: "Settings",
      items: [
        ...upgradeCmdItems,
        ...timezoneCmdItems,
        ...notificationCmdItems,
        ...authCmdItems,
        ...showAccountsCmdItems,
        ...showBillingCmdItems,
        ...discountCodeCmdItems,
        ...referralCmdItems,
        ...showBookingCmdItems,
        ...meetingPageCmdItems,
        ...logoutCmdItems,
      ],
    },
    ...getMoreCommandPaletteSections(currentView),
  ];

  // Resolved against the already-built items so a stale id (hidden by auth
  // state, or an item that no longer exists) is skipped silently rather than
  // rendering a broken row. Recent items still also appear in their normal
  // section — this is a convenience shortcut, not a move.
  const itemsById = new Map<string, CommandItem>(
    sections.flatMap((section) => section.items.map((item) => [item.id, item])),
  );
  // A recent command that is still loading (meeting page, billing) resolves
  // to its pending row, so Recent keeps its height instead of growing a row a
  // beat later.
  const resolveRecent = (id: string) => {
    const pendingId = PENDING_CMD_ID_BY_LOADED_ID[id];
    return (
      itemsById.get(id) ?? (pendingId ? itemsById.get(pendingId) : undefined)
    );
  };
  const recentItems = recentCommandIds
    .map(resolveRecent)
    .filter((item): item is CommandItem => item !== undefined)
    .slice(0, MAX_RECENT_ITEMS);
  const sectionsWithRecent: CommandSection[] =
    recentItems.length > 0
      ? [
          { id: RECENT_SECTION_ID, heading: "Recent", items: recentItems },
          ...sections,
        ]
      : sections;

  if (!open) return null;

  return (
    <CommandPaletteContent
      currentView={currentView}
      placeholder={palettePlaceholder}
      sections={sectionsWithRecent}
      onGoToCalendarDate={onGoToCalendarDate}
    />
  );
};

export const LifeCommandPalette = ({
  placeholder,
}: {
  placeholder: string;
}) => {
  const open = useSettingsStore(selectIsCmdPaletteOpen);
  useAppLockReason("commandPalette", open);
  const navigateToCalendarView = useCalendarViewNavigation();
  const themeCmdItems = useThemeCmdItems();
  const discountCodeCmdItems = useDiscountCodeCmdItems();
  const referralCmdItems = useReferralCmdItems();
  const timezoneCmdItems = useTimezoneCmdItems();
  const notificationCmdItems = useNotificationCmdItems();
  const legendCmdItems = usePaletteLegendCmdItems();
  const shortcutTipsCmdItems = useShortcutTipsCmdItems();

  if (!open) return null;

  return (
    <CommandPaletteContent
      currentView="life"
      placeholder={placeholder}
      sections={[
        {
          id: "navigation",
          heading: "Navigation",
          items: [
            ...getNavigationCommandItems({
              currentView: "life",
              onNavigateToView: (viewName) => {
                void navigateToCalendarView(viewName);
              },
            }),
            ...shortcutTipsCmdItems,
            ...legendCmdItems,
          ],
        },
        {
          id: "appearance",
          heading: "Appearance",
          items: themeCmdItems,
        },
        {
          id: "settings",
          heading: "Settings",
          items: [
            ...timezoneCmdItems,
            ...notificationCmdItems,
            ...discountCodeCmdItems,
            ...referralCmdItems,
          ],
        },
        ...getMoreCommandPaletteSections("life"),
      ]}
    />
  );
};
