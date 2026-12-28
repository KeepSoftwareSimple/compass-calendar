import { type FC } from "react";
import { type GridEvent as GridEventEntity } from "@web/common/types/web.event.types";
import { focusEventFormTitle } from "@web/common/utils/form/form.util";
import { type GridEventDraft } from "@web/events/event-draft.types";
import { gridEventDraftToGridEvent } from "@web/events/grid-event-draft.adapter";
import { draftActions, isEventFormOpen } from "@web/events/stores/draft.store";
import { GridAllDayEventMemo } from "@web/grid/components/GridAllDayEvent";
import { GridTimedEvent } from "@web/grid/components/GridTimedEvent";
import { getWeekInteractionTargetAttributes } from "@web/grid/interaction/view-event-registry";
import {
  draftToAllDayRowGridEvent,
  isDraftRenderedInAllDayRow,
} from "@web/grid/layout/all-day-draft.position";
import { type TimedDeckLayout } from "@web/grid/layout/timed-deck.layout";
import { type Measurements_Grid } from "@web/views/Week/hooks/grid/useGridLayout";
import { useWeekVisibleDates } from "@web/views/Week/hooks/grid/useWeekVisibleDates";
import { type WeekProps } from "@web/views/Week/hooks/useWeek";

interface Props {
  activeAllDayDraftEvent?: GridEventEntity | null;
  deckLayout?: TimedDeckLayout | null;
  draft: GridEventDraft;
  measurements: Measurements_Grid;
  recurringPreviews?: readonly GridEventEntity[];
  weekProps: WeekProps;
}

const openDraftFormOrFocusTitle = () => {
  if (!isEventFormOpen()) {
    draftActions.setFormOpen(true);
    return;
  }
  focusEventFormTitle();
};

export const GridDraft: FC<Props> = ({
  activeAllDayDraftEvent = null,
  deckLayout = null,
  draft,
  measurements,
  recurringPreviews = [],
  weekProps,
}) => {
  const draftAsGridEvent = gridEventDraftToGridEvent(draft);
  // The editing ring marks a saved event that is open in the sidebar. A new
  // event is already the only draft on the grid, so it goes without one.
  const sidebarEditingRing = draft.kind === "edit" && isEventFormOpen();
  const visibleDates = useWeekVisibleDates(weekProps.component.weekDays);
  const rendersInAllDayRow = isDraftRenderedInAllDayRow(draft);
  const allDayDraftEvent = rendersInAllDayRow
    ? (activeAllDayDraftEvent ?? draftToAllDayRowGridEvent(draft))
    : draftAsGridEvent;
  const draftEventType = rendersInAllDayRow ? "all-day" : "timed";
  const draftInteractionAttributes = draftAsGridEvent._id
    ? {
        ...getWeekInteractionTargetAttributes({
          eventId: draftAsGridEvent._id,
          eventType: draftEventType,
        }),
        "data-grid-event-surface": "draft",
      }
    : undefined;

  return (
    <>
      {recurringPreviews.map((preview) => (
        <GridTimedEvent
          displayMode="draft"
          event={preview}
          interactionAttributes={
            preview._id
              ? getWeekInteractionTargetAttributes({
                  eventId: preview._id,
                  eventType: "timed",
                })
              : undefined
          }
          key={`draft-preview-${preview.startDate}`}
          measurements={measurements}
          visibleDates={visibleDates}
        />
      ))}

      {rendersInAllDayRow ? (
        <GridAllDayEventMemo
          event={allDayDraftEvent}
          interactionAttributes={draftInteractionAttributes}
          isPlaceholder={false}
          isSelected={sidebarEditingRing}
          key={`draft-${draftAsGridEvent._id}`}
          measurements={measurements}
          onEventKeyDown={openDraftFormOrFocusTitle}
          visibleDates={visibleDates}
        />
      ) : (
        <GridTimedEvent
          deckLayout={deckLayout}
          displayMode="draft"
          event={draftAsGridEvent}
          interactionAttributes={draftInteractionAttributes}
          isSelected={sidebarEditingRing}
          key={`draft-${draftAsGridEvent._id}`}
          measurements={measurements}
          onEventKeyDown={openDraftFormOrFocusTitle}
          visibleDates={visibleDates}
        />
      )}
    </>
  );
};
