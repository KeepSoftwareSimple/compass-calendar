import { type FC, type ReactNode, useRef } from "react";
import { type Dayjs } from "@core/util/date/dayjs";
import {
  selectIsPickingAvailability,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { ZIndex } from "@web/common/constants/web.constants";
import { AbsoluteOverflowLoader } from "@web/components/AbsoluteOverflowLoader/AbsoluteOverflowLoader";
import { PixelPirateScouting } from "@web/components/WelcomeModal/PixelPirateScouting";
import { GridPointerGestureLayer } from "@web/grid/components/GridPointerGestureLayer";
import { type GridPointerGestureOptions } from "@web/grid/interaction/use-grid-pointer-gestures";
import {
  type GridRefs,
  type GridVisibleDate,
} from "@web/grid/types/grid.types";
import { type EmptyGridPointerTarget } from "@web/views/Week/pointer-intent/grid-pointer-target";
import { useAttachPointerIntentTracker } from "@web/views/Week/pointer-intent/useAttachPointerIntentTracker";
import { AllDayGridRow } from "./AllDayGridRow";
import { EventGridRetryOverlay } from "./EventGridRetryOverlay";
import { TimedGrid } from "./TimedGrid";

export interface EventGridProps {
  allDayEventsLayer: ReactNode;
  /** Per visible column: all-day events folded below the collapsed lanes. */
  allDayHiddenCounts?: readonly number[];
  /** Show every all-day lane (an all-day draft sits in a folded lane). */
  allDayForceExpanded?: boolean;
  allDayRowsCount?: number;
  gridRefs: GridRefs;
  /** First load, or refetch after a failed load (Retry). */
  isLoadingEvents?: boolean;
  /** Failed fetch with nothing reliable to show. */
  isErrorEvents?: boolean;
  /**
   * Google import is in progress and the visible range has no events yet —
   * show a non-blocking scouting indicator instead of a blank grid.
   */
  isImportingEmpty?: boolean;
  /**
   * The first Google import failed (or stalled into attention) and the visible
   * range is still empty — show an error with Retry instead of a blank grid.
   */
  isImportFailed?: boolean;
  onCreateAtGridSlot?: (target: EmptyGridPointerTarget) => boolean;
  pointerGestures?: Omit<GridPointerGestureOptions, "rootRef">;
  onRetryEvents?: () => void;
  onRetryImport?: () => void;
  timedEventsLayer: ReactNode;
  today: Dayjs;
  visibleDates: GridVisibleDate[];
  /** Day-view calendar column currently focused via hold-Mod jump. */
  highlightedColumnKey?: string | null;
}

export const EventGrid: FC<EventGridProps> = ({
  allDayEventsLayer,
  allDayHiddenCounts,
  allDayForceExpanded = false,
  allDayRowsCount = 0,
  gridRefs,
  isLoadingEvents = false,
  isErrorEvents = false,
  isImportingEmpty = false,
  isImportFailed = false,
  onCreateAtGridSlot,
  pointerGestures,
  onRetryEvents,
  onRetryImport,
  timedEventsLayer,
  today,
  visibleDates,
  highlightedColumnKey = null,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const isPickingAvailability = useAvailabilityStore(
    selectIsPickingAvailability,
  );
  useAttachPointerIntentTracker(
    isErrorEvents || isImportFailed ? undefined : onCreateAtGridSlot,
  );
  return (
    <div
      ref={rootRef}
      // While picking times, event cards let presses through to the grid
      // (see gridEventCardClassName), so a pick never opens or moves one.
      data-picking-availability={isPickingAvailability || undefined}
      className="relative flex min-h-0 w-full flex-1 flex-col data-[grid-pointer-active]:select-none [&_[data-grid-pointer-source]]:opacity-40!"
    >
      {pointerGestures && !isErrorEvents && !isImportFailed && (
        <GridPointerGestureLayer {...pointerGestures} rootRef={rootRef} />
      )}
      <AllDayGridRow
        allDayColumnsRef={gridRefs.allDayRef}
        allDayRowRef={gridRefs.allDayRowRef}
        eventsLayer={allDayEventsLayer}
        forceExpanded={allDayForceExpanded}
        hiddenCountsByColumn={allDayHiddenCounts}
        highlightedColumnKey={highlightedColumnKey}
        rowsCount={allDayRowsCount}
        visibleDates={visibleDates}
      />
      <TimedGrid
        eventsLayer={timedEventsLayer}
        highlightedColumnKey={highlightedColumnKey}
        timedColumnsRef={gridRefs.timedColumnsElementRef}
        timedGridRef={gridRefs.mainGridElementRef}
        today={today}
        visibleDates={visibleDates}
      />
      {/* Sibling overlay, not an outline on TimedGrid itself, so the ring isn't clipped by overflow-y-auto and includes the all-day row above. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden shadow-[inset_0_0_0_2px_var(--accent)] outline outline-2 outline-accent outline-offset-0 peer-focus:block peer-focus-visible:block"
        data-testid="grid-focus-indicator"
      />
      {isLoadingEvents && (
        // First load: keep grid chrome (hour lines, columns) visible under a
        // small non-blocking spinner — no opaque fill or blur. Retry after
        // error stays opaque and blocks the grid so Retry cannot click through.
        <AbsoluteOverflowLoader
          aria-label="Loading events"
          className={
            isErrorEvents
              ? "bg-background"
              : "pointer-events-none backdrop-blur-none"
          }
          role="status"
          style={{ zIndex: ZIndex.MAX }}
        />
      )}
      {isImportingEmpty &&
        !isLoadingEvents &&
        !isErrorEvents &&
        !isImportFailed && (
          <div
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 px-4"
            style={{ zIndex: ZIndex.MAX }}
          >
            <div aria-hidden="true">
              <PixelPirateScouting className="h-16 w-16" />
            </div>
            <p className="text-sm text-text-muted" role="status">
              Adding your calendar…
            </p>
          </div>
        )}
      {isImportFailed && !isLoadingEvents && !isErrorEvents && (
        <EventGridRetryOverlay
          message="Couldn't add your calendar."
          onRetry={onRetryImport}
        />
      )}
      {isErrorEvents && !isLoadingEvents && (
        <EventGridRetryOverlay
          message="Couldn't load events."
          onRetry={onRetryEvents}
        />
      )}
    </div>
  );
};

/**
 * First load, or a Retry refetch after failure — both should show the loader.
 * A remote read waiting on sign-in never starts, so it shows no loader (#5033).
 */
export function isEventGridLoading(
  isPending: boolean,
  isError: boolean,
  isFetching: boolean,
  isAwaitingSignIn = false,
): boolean {
  if (isAwaitingSignIn) return false;
  return isPending || (isError && isFetching);
}
