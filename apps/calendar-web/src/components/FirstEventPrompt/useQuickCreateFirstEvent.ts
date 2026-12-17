import { useCallback } from "react";
import { track } from "@web/auth/posthog/track";
import { useCalendarsQuery } from "@web/calendars/calendar.query";
import { useDefaultTargetCalendar } from "@web/calendars/useDefaultTargetCalendar";
import { createTimedDraft } from "@web/common/utils/draft/draft.util";
import { useToday } from "@web/views/Week/hooks/useToday";

/** Opens the real editor; only the user's explicit Save writes an event. */
export function useQuickCreateFirstEvent() {
  const { data: calendars } = useCalendarsQuery();
  const targetCalendar = useDefaultTargetCalendar(calendars ?? []);
  const { today } = useToday();
  const calendarId = targetCalendar?.id;

  return useCallback(() => {
    if (!calendarId) return;
    createTimedDraft(today.startOf("day"), "createShortcut", calendarId);
    track("first_event_prompt_clicked");
  }, [calendarId, today]);
}
