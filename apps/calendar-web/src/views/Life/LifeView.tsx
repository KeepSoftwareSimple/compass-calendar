import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HORIZON_PAST_MONTHS } from "@core/constants/sync-horizon.constants";
import {
  formatDateInputValue,
  getCurrentWeekLabel,
  getRandomLifespan,
  getTotalLifeDots,
  getWeekLivedCount,
  LIFE_VARIATION_ORDER,
  LIFE_VARIATIONS,
  parseLifeDate,
} from "@core/life/life-math";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import dayjs from "@core/util/date/dayjs";
import { useIsTrialing } from "@web/billing/useIsTrialing";
import {
  DEFAULT_CALENDAR_ROUTE,
  ROOT_ROUTES,
  ROUTE_IDS,
} from "@web/common/constants/routes";
import {
  ID_LIFE_WEEK_EVENTS,
  ID_MAIN,
} from "@web/common/constants/web.constants";
import { useCanonicalPath } from "@web/common/hooks/useCanonicalPath";
import { useMediaQuery } from "@web/common/hooks/useMediaQuery";
import { useResponsiveLayout } from "@web/components/AuthenticatedLayout/useResponsiveLayout";
import { CalendarHeader } from "@web/components/CalendarHeader/CalendarHeader";
import { LifeCommandPalette } from "@web/components/CommandPalette/CommandPalette";
import { COMMAND_PALETTE_PLACEHOLDER } from "@web/components/CommandPalette/more.cmd.constants";
import { ResizableSidebarPanel } from "@web/components/Sidebar/ResizableSidebarPanel";
import { SidebarShell } from "@web/components/Sidebar/SidebarShell";
import { useSidebarShortcuts } from "@web/components/Sidebar/useSidebarShortcuts";
import {
  focusSidebarControl,
  SIDEBAR_DISMISS_CONTROL,
} from "@web/components/Sidebar/util/sidebarControlFocus.util";
import { useEventRepositorySource } from "@web/events/repositories/event.repository.source.store";
import {
  selectIsSidebarOpen,
  useViewStore,
  viewActions,
} from "@web/events/stores/view.store";
import { PageJumpHints } from "@web/shortcuts/page-jump/PageJumpHints";
import { LIFE_PAGE_JUMP_TARGETS } from "@web/shortcuts/page-jump/page-jump.targets";
import { getShortcutMenuSections } from "@web/shortcuts/shortcuts.registry";
import { shortcutHintProgressActions } from "@web/shortcuts/tips/shortcut-tips.progress.store";
import { useLifeUiFocusShortcuts } from "@web/shortcuts/ui-focus/useUiFocusShortcuts";
import {
  useAppShortcut,
  useAppShortcutUp,
} from "@web/shortcuts/useAppShortcut";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import { LifeWeekPreview } from "@web/views/Life/LifeWeekPreview";
import { isLifeThisWeekFocusEligible } from "@web/views/Life/life-this-week-focus";
import { useLifePreferences } from "@web/views/Life/useLifePreferences";
import { LifeGrid } from "./LifeGrid";
import { LifeSidebarContent } from "./LifeSidebarContent";
import { LifeViewIntroModal } from "./LifeViewIntroModal";
import { type LifePreferences } from "./life-preferences.storage";
import { applyLifeSearch } from "./life-search";
import { useLifeViewIntro } from "./useLifeViewIntro";

interface LifeViewProps {
  today?: Date;
}

const sidebarJumpTargets = LIFE_PAGE_JUMP_TARGETS.filter(
  ({ id }) => id !== "view-select" && id !== "life-grid",
);

const WEEK_EVENTS_SCROLL_STEP = 120;

function formatWeeks(value: number) {
  return new Intl.NumberFormat().format(value);
}

function scrollWeekEvents(direction: -1 | 1, event: KeyboardEvent) {
  const list = document.getElementById(ID_LIFE_WEEK_EVENTS);
  if (!list) return;
  event.preventDefault();
  list.scrollBy({ top: direction * WEEK_EVENTS_SCROLL_STEP });
  shortcutHintProgressActions.demonstrate("life-events-scroll");
}

export function LifeView({ today }: LifeViewProps) {
  useCanonicalPath(ROOT_ROUTES.LIFE);
  const lifeViewIntro = useLifeViewIntro();
  const currentDate = useMemo(() => today ?? new Date(), [today]);
  const navigate = useNavigate();
  const search = useSearch({ from: ROUTE_IDS.LIFE });
  const isSidebarOpen = useViewStore(selectIsSidebarOpen);
  const usesFullWidthSidebar = useMediaQuery("(max-width: 639px)");
  const sidebarCoversGrid = usesFullWidthSidebar && isSidebarOpen;
  const currentWeekRef = useRef<HTMLButtonElement>(null);
  const settings = useLifePreferences();
  const preferences = useMemo(
    () => applyLifeSearch(settings.preferences, search, currentDate),
    [settings.preferences, search, currentDate],
  );
  const setPreferences = useCallback(
    (update: (current: LifePreferences) => LifePreferences) => {
      if (!settings.canEdit) return;
      const next = update(preferences);
      settings.setPreferences(() => next);
      void navigate({
        to: ROOT_ROUTES.LIFE,
        replace: true,
        search: { age: next.lifespan, variation: next.variation },
      });
    },
    [settings.canEdit, settings.setPreferences, preferences, navigate],
  );
  const totalDots = useMemo(
    () => getTotalLifeDots(preferences.lifespan),
    [preferences.lifespan],
  );
  const weeksLived = useMemo(
    () => getWeekLivedCount(preferences.birthDate, totalDots, currentDate),
    [preferences.birthDate, totalDots, currentDate],
  );
  const [grid, setGrid] = useState(() => ({
    birthDate: preferences.birthDate,
    selected: search.week ?? null,
    zoom: search.zoom ?? 0,
  }));
  if (grid.birthDate !== preferences.birthDate) {
    setGrid({
      birthDate: preferences.birthDate,
      selected: search.week ?? null,
      zoom: grid.zoom,
    });
  }
  const birthDate = parseLifeDate(preferences.birthDate);
  const hasBirthDate = birthDate !== null;
  const activeWeek =
    birthDate && grid.selected !== null && grid.selected < totalDots
      ? grid.selected
      : null;
  const selectedDate =
    activeWeek !== null && birthDate ? new Date(birthDate) : null;
  selectedDate?.setDate(selectedDate.getDate() + (activeWeek ?? 0) * 7);
  const dateString = selectedDate && formatDateInputValue(selectedDate);
  const source = useEventRepositorySource();
  const zone = useEffectiveTimeZone();
  const historical =
    source === "remote" &&
    dateString !== null &&
    dayjs
      .tz(dateString, zone)
      .isBefore(dayjs(currentDate).subtract(HORIZON_PAST_MONTHS, "month"));
  const openWeek =
    activeWeek === null || !dateString
      ? undefined
      : async () => {
          await navigate({
            to: ROOT_ROUTES.LIFE,
            replace: true,
            search: {
              age: preferences.lifespan,
              variation: preferences.variation,
              week: activeWeek,
              zoom: grid.zoom,
            },
          });
          // Life weeks start on the birthday's weekday; the week view uses
          // the URL date as its first column, so snap to the calendar week.
          await navigate({
            to: ROOT_ROUTES.WEEK_DATE,
            params: {
              dateString: dayjs(dateString)
                .startOf("week")
                .format(dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT),
            },
          });
        };
  const selectWeek = (selected: number) =>
    setGrid((current) =>
      current.selected === selected ? current : { ...current, selected },
    );
  const summary = hasBirthDate
    ? `${formatWeeks(weeksLived)} weeks lived - ${Math.round((weeksLived / totalDots) * 100)}%`
    : "";
  const currentWeekLabel = hasBirthDate
    ? getCurrentWeekLabel(currentDate, weeksLived, totalDots)
    : undefined;

  useResponsiveLayout();

  useEffect(() => {
    if (!settings.canEdit) return;
    navigate({
      to: ROOT_ROUTES.LIFE,
      replace: true,
      search: (currentSearch) => ({
        ...currentSearch,
        age: preferences.lifespan,
        variation: preferences.variation,
      }),
    });
  }, [navigate, preferences.lifespan, preferences.variation, settings.canEdit]);

  useSidebarShortcuts();
  useLifeUiFocusShortcuts();
  const isTrialing = useIsTrialing();
  const shortcutSections = useMemo(
    () =>
      getShortcutMenuSections({
        view: "life",
        isViewingCurrentPeriod: true,
        isTrialing,
      }),
    [isTrialing],
  );
  const onPreferencesChange = useCallback(
    (update: (current: LifePreferences) => LifePreferences) => {
      setPreferences(update);
    },
    [setPreferences],
  );
  const focusCurrentWeek = useCallback(() => {
    const currentWeek = currentWeekRef.current;
    if (!currentWeek) return;

    const focus = () => {
      currentWeek.scrollIntoView({ block: "center" });
      currentWeek.focus({ preventScroll: true });
    };
    if (currentWeek.closest("[inert]")) {
      viewActions.syncSidebarOpen(false);
      requestAnimationFrame(focus);
    } else {
      focus();
    }
    shortcutHintProgressActions.demonstrate("life-this-week");
  }, []);
  const cycleVariation = useCallback(
    (direction: -1 | 1) => {
      setPreferences((current) => {
        const currentIndex = LIFE_VARIATION_ORDER.indexOf(current.variation);
        const nextIndex =
          (currentIndex + direction + LIFE_VARIATION_ORDER.length) %
          LIFE_VARIATION_ORDER.length;
        const variation = LIFE_VARIATION_ORDER[nextIndex];
        const lifespan =
          variation === "random"
            ? getRandomLifespan(current.birthDate, currentDate)
            : LIFE_VARIATIONS[variation].defaultLifespan;

        return { ...current, lifespan, variation };
      });
    },
    [currentDate, setPreferences],
  );
  const saveBirthDate = useCallback(
    (date: Date) => {
      const birthDate = formatDateInputValue(date);
      setPreferences((current) => ({
        ...current,
        birthDate,
        lifespan:
          current.variation === "random"
            ? getRandomLifespan(birthDate, currentDate)
            : current.lifespan,
      }));
    },
    [currentDate, setPreferences],
  );
  const shuffleAge = useCallback(() => {
    setPreferences((current) => ({
      ...current,
      lifespan: getRandomLifespan(current.birthDate, currentDate),
      variation: "random",
    }));
  }, [currentDate, setPreferences]);

  const lifeNav = APP_SHORTCUT_BINDINGS;
  useAppShortcutUp(lifeNav.navLifeCurrent.hotkey, focusCurrentWeek, {
    shortcutId: "nav-life-current",
  });
  useAppShortcutUp(lifeNav.navLifePrevious.hotkey, () => cycleVariation(-1), {
    shortcutId: "nav-life-prev",
    enabled: settings.canEdit,
  });
  useAppShortcutUp(lifeNav.navLifeNext.hotkey, () => cycleVariation(1), {
    shortcutId: "nav-life-next",
    enabled: settings.canEdit,
  });
  useAppShortcut(
    lifeNav.navLifeEventsUp.hotkey,
    (event) => scrollWeekEvents(-1, event),
    { shortcutId: "nav-life-events-up" },
  );
  useAppShortcut(
    lifeNav.navLifeEventsDown.hotkey,
    (event) => scrollWeekEvents(1, event),
    { shortcutId: "nav-life-events-down" },
  );

  const settingsNotice = settings.error && (
    <div className="mr-5 flex shrink-0 flex-wrap items-center gap-x-2 py-2 text-sm">
      <p role="alert">{settings.error}</p>
      {!settings.canEdit && (
        <button
          type="button"
          className="rounded-sm underline focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void settings.retry()}
        >
          Retry
        </button>
      )}
    </div>
  );
  const sidebar = (
    <SidebarShell
      lifeThisWeekEligible={isLifeThisWeekFocusEligible(preferences)}
      shortcutSections={shortcutSections}
      shortcutsViewLabel="Life"
    >
      {sidebarCoversGrid && settingsNotice && (
        <div className="px-5">{settingsNotice}</div>
      )}
      <LifeSidebarContent
        canEdit={settings.canEdit}
        loadingSummary={settings.isLoading && !hasBirthDate}
        onCycleVariation={cycleVariation}
        preferences={preferences}
        onShuffleAge={shuffleAge}
        summary={summary}
        today={currentDate}
        onBirthDateChange={saveBirthDate}
        onPreferencesChange={onPreferencesChange}
        weekPreview={
          activeWeek !== null && dateString && isSidebarOpen ? (
            <LifeWeekPreview
              week={activeWeek}
              date={dateString}
              historical={historical}
              onOpenWeek={openWeek}
            />
          ) : null
        }
      />
    </SidebarShell>
  );

  return (
    <div className="relative flex h-dvh w-full overflow-hidden">
      <LifeViewIntroModal
        {...lifeViewIntro}
        mounted={settings.canEdit && (lifeViewIntro.mounted || !hasBirthDate)}
        birthDatePrompt={
          hasBirthDate
            ? undefined
            : {
                today: currentDate,
                onSubmit: saveBirthDate,
                onLeave: () => void navigate({ to: DEFAULT_CALENDAR_ROUTE }),
              }
        }
      />
      <LifeCommandPalette placeholder={COMMAND_PALETTE_PLACEHOLDER} />
      <PageJumpHints
        targets={
          sidebarCoversGrid ? sidebarJumpTargets : LIFE_PAGE_JUMP_TARGETS
        }
      />

      <main
        className="isolate flex min-w-0 flex-1 flex-col overflow-hidden bg-background pt-5 pl-4 xl:pl-8"
        id={ID_MAIN}
        inert={sidebarCoversGrid}
      >
        <CalendarHeader
          label="Life"
          navigationDisabled={!settings.canEdit}
          nextLabel="Next life variation"
          onNext={() => cycleVariation(1)}
          onPrev={() => cycleVariation(-1)}
          prevLabel="Previous life variation"
        />
        {!sidebarCoversGrid && settingsNotice}
        <LifeGrid
          hasBirthDate={hasBirthDate}
          summary={summary}
          initialWeek={search.week}
          currentWeekLabel={currentWeekLabel}
          currentWeekRef={currentWeekRef}
          totalDots={totalDots}
          weeksLived={weeksLived}
          active={activeWeek}
          zoom={grid.zoom}
          onZoomChange={(zoom) => setGrid((current) => ({ ...current, zoom }))}
          onSelectWeek={selectWeek}
          onOpenWeek={openWeek}
          onActivateWeek={(index) => {
            selectWeek(index);
            if (!isSidebarOpen) {
              viewActions.syncSidebarOpen(true);
              if (usesFullWidthSidebar) {
                focusSidebarControl(SIDEBAR_DISMISS_CONTROL);
              }
            }
          }}
        />
      </main>

      {usesFullWidthSidebar ? (
        isSidebarOpen && <div className="absolute inset-0 z-10">{sidebar}</div>
      ) : (
        <ResizableSidebarPanel isOpen={isSidebarOpen}>
          {sidebar}
        </ResizableSidebarPanel>
      )}
    </div>
  );
}

export default LifeView;
