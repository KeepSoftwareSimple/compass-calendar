import { Origin } from "@core/constants/core.constants";
import { type Calendar } from "@core/types/calendar.contracts";
import { type CompassEvent } from "@core/types/compass-event.contracts";
import { type CalendarId, type EventId } from "@core/types/domain-primitives";
import { type Event } from "@core/types/event.contracts";
import {
  type Attendee,
  type AttendeeInput,
} from "@core/types/event-attendance.contracts";
import {
  type EventColorSlot,
  withColor,
  withColorHex,
} from "@core/types/event-color.contracts";
import {
  type CreateEventInput,
  type RecurrenceScope,
} from "@core/types/event-command.contracts";
import { formatInstantInTimeZone } from "@core/util/date/civil-day";
import dayjs from "@core/util/date/dayjs";
import { detailsLocationForUndo } from "@core/util/event/event-details-equal-for-undo";
import { type GridEvent } from "@web/common/types/web.event.types";
import { gridEventDefaultPosition } from "@web/common/utils/event/event.util";
import {
  type ParseEventDraftResult,
  parseEventDraft,
} from "@web/events/event-draft.parser";
import {
  type EventDraft,
  type GridEventDraft,
  type GridScheduleDraft,
} from "@web/events/event-draft.types";
import { gridRecurrenceFromEvent } from "@web/events/grid-event-recurrence";
import { getEffectiveTimeZone } from "@web/timezone/effective-timezone.store";
import {
  calendarDateInEffectiveTimeZone,
  inEffectiveTimeZone,
} from "@web/timezone/in-time-zone";

function gridScheduleFromEvent(event: Event): GridScheduleDraft | null {
  const { schedule } = event;

  if (schedule.kind === "timed") {
    return {
      kind: "timed",
      start: new Date(schedule.start),
      end: new Date(schedule.end),
      timeZone: schedule.timeZone,
    };
  }

  if (schedule.kind === "allDay") {
    return allDayGridSchedule(schedule.start, schedule.end);
  }

  return null;
}

export function createGridEventDraft(
  schedule: GridScheduleDraft,
  clientId?: EventId,
  calendarId: CalendarId | null = null,
): GridEventDraft {
  return {
    kind: "create",
    source: null,
    clientId,
    values: {
      title: "",
      description: "",
      location: "",
      schedule,
      calendarId,
      color: null,
      recurrence: { kind: "single" },
    },
  };
}

export function createGridEventDraftFromGridEvent(
  event: GridEvent,
  sourceEvent?: Event | null,
): GridEventDraft | null {
  if (sourceEvent) {
    return editGridEventDraft(sourceEvent);
  }

  if (!event.startDate || !event.endDate) {
    return null;
  }

  return createGridEventDraft(
    event.isAllDay
      ? {
          kind: "allDay",
          start: new Date(event.startDate),
          end: new Date(event.endDate),
        }
      : timedGridSchedule(new Date(event.startDate), new Date(event.endDate)),
    event._id ? (event._id as EventId) : undefined,
    event.calendarId ?? null,
  );
}

export function editGridEventDraft(
  event: Event,
  scope: RecurrenceScope = "this",
): GridEventDraft | null {
  const schedule = gridScheduleFromEvent(event);
  if (!schedule) return null;

  return {
    kind: "edit",
    source: event,
    values: {
      ...editableDetailsFromEvent(event),
      schedule,
      calendarId: event.calendarId,
      recurrence: { kind: "preserve" },
      scope,
    },
  };
}

// A duplicate is a brand-new, standalone event: it starts from the source
// event's fields but is never linked back to it (kind "create", source
// null), so editing/deleting the duplicate never touches the original.
//
// Defaults the new draft's calendar to the source event's calendar only when
// that calendar is still writable - duplicating an event viewed on a
// read-only calendar can't recreate it there, so this leaves calendarId
// unset and lets the same null-calendarId fallback every other new draft
// uses (CalendarSelect's displayed default, useSaveEventForm.ts's
// submit-time fallback) pick the default target
// calendar instead.
//
// Series bases keep their RRULE on duplicate (legacy MapEvent.removeProviderData
// behavior). Occurrences become standalone — they only carry a seriesId link,
// not a rule of their own.
export function duplicateGridEventDraft(
  event: Event,
  calendars: Calendar[],
): Extract<GridEventDraft, { kind: "create" }> | null {
  const schedule = gridScheduleFromEvent(event);
  if (!schedule) return null;

  const sourceCalendar = calendars.find(
    (calendar) => calendar.id === event.calendarId,
  );
  const calendarId: CalendarId | null = sourceCalendar?.capabilities.canWrite
    ? event.calendarId
    : null;

  return {
    kind: "create",
    source: null,
    values: {
      ...editableDetailsFromEvent(event),
      schedule,
      calendarId,
      recurrence:
        event.recurrence.kind === "series"
          ? { kind: "series", rules: [...event.recurrence.rules] }
          : { kind: "single" },
    },
  };
}

// The two branches look identical, but each is required to keep GridEventDraft's
// discriminated union narrowed: spreading `draft` without branching on `kind`
// loses the correlation between `kind` and `values`'s create/edit shape.
export function replaceGridDraftSchedule(
  draft: GridEventDraft,
  schedule: GridScheduleDraft,
): GridEventDraft {
  if (draft.kind === "create") {
    return { ...draft, values: { ...draft.values, schedule } };
  }

  return { ...draft, values: { ...draft.values, schedule } };
}

export function parseGridEventDraft(
  draft: GridEventDraft,
): ParseEventDraftResult {
  const eventDraft: EventDraft =
    draft.kind === "create"
      ? {
          mode: "create",
          isDirty: true,
          submitError: null,
          values: draft.values,
        }
      : {
          mode: "edit",
          eventId: draft.source.id,
          originalCalendarId: draft.source.calendarId,
          isDirty: true,
          submitError: null,
          values: draft.values,
        };

  const parsed = parseEventDraft(
    eventDraft,
    draft.kind === "edit" ? draft.source : undefined,
  );
  if (
    parsed.ok &&
    parsed.mode === "create" &&
    draft.kind === "create" &&
    draft.clientId
  ) {
    return { ...parsed, input: { ...parsed.input, id: draft.clientId } };
  }
  return parsed;
}

export function timedGridSchedule(start: Date, end: Date): GridScheduleDraft {
  return { kind: "timed", start, end, timeZone: getEffectiveTimeZone() };
}

// All-day draft Dates are midnight in the effective calendar timezone.
// Parsing YYYY-MM-DD as browser-local midnight, then formatting with
// inEffectiveTimeZone, shifts the calendar day when the pin is west of the
// runtime zone.
export function allDayGridSchedule(
  start: string,
  end: string,
): GridScheduleDraft {
  return {
    kind: "allDay",
    start: calendarDateInEffectiveTimeZone(start).toDate(),
    end: calendarDateInEffectiveTimeZone(end).toDate(),
  };
}

// Reflects the draft's *live* recurrence edit (e.g. from RecurrenceSection's
// toggle, mid-form), not just the source event's original recurrence — a
// user editing recurrence on an existing draft must see that edit echoed
// back through the CompassEvent projection the form renders from.
function legacyRecurrenceFromDraft(
  draft: GridEventDraft,
  seriesRules?: readonly string[],
): CompassEvent["recurrence"] {
  const { recurrence } = draft.values;

  if (draft.kind === "edit" && recurrence.kind === "preserve") {
    return gridRecurrenceFromEvent(draft.source, seriesRules);
  }

  if (recurrence.kind === "series") {
    const eventId =
      draft.kind === "edit" && draft.source.recurrence.kind === "occurrence"
        ? draft.source.recurrence.seriesId
        : undefined;

    return { rule: [...recurrence.rules], ...(eventId ? { eventId } : {}) };
  }

  // "single": explicitly no recurrence. `rule: null` (not undefined)
  // mirrors useRecurrence.ts's toggleRecurrence-off shape so `hasRecurrence`
  // reads false rather than falling through to a stale truthy rule.
  return { rule: null as unknown as string[] };
}

export function getGridDraftId(draft: GridEventDraft): string | undefined {
  return draft.kind === "edit" ? draft.source.id : draft.clientId;
}

/**
 * Direct GridEventDraft → GridEvent for the draft render hot path.
 */
function gridEventDraftColorHex(draft: GridEventDraft): string | undefined {
  if (draft.values.color != null) return undefined;
  if (draft.kind !== "edit" || draft.source.content.kind !== "details") {
    return undefined;
  }
  return draft.source.content.colorHex ?? undefined;
}

export function gridEventDraftToGridEvent(draft: GridEventDraft): GridEvent {
  const { schedule } = draft.values;
  const color = draft.values.color ?? undefined;
  const colorHex = gridEventDraftColorHex(draft);
  const isAllDay = schedule.kind === "allDay";
  const timedZone =
    schedule.kind === "timed"
      ? (schedule.timeZone ?? getEffectiveTimeZone())
      : getEffectiveTimeZone();

  return {
    _id: getGridDraftId(draft),
    title: draft.values.title,
    description: draft.values.description,
    origin: Origin.COMPASS,
    user: "",
    isAllDay,
    startDate: isAllDay
      ? toDateOnlyString(schedule.start)
      : formatInstantInTimeZone(schedule.start, timedZone),
    endDate: isAllDay
      ? toDateOnlyString(schedule.end)
      : formatInstantInTimeZone(schedule.end, timedZone),
    ...(schedule.kind === "timed" ? { timeZone: timedZone } : {}),
    recurrence: legacyRecurrenceFromDraft(draft),
    position: gridEventDefaultPosition,
    calendarId: draft.values.calendarId ?? undefined,
    isBusy: draft.kind === "edit" && draft.source.content.kind === "busy",
    ...withColor(color),
    ...withColorHex(colorHex),
  };
}

export function resolveDraftRecurrenceRules(
  draft: GridEventDraft,
  seriesRules?: readonly string[],
): string[] {
  const rule = legacyRecurrenceFromDraft(draft, seriesRules)?.rule;
  return Array.isArray(rule) ? [...rule] : [];
}

export function scheduleTimeZoneFromDraft(draft: GridEventDraft): string {
  const { schedule } = draft.values;
  if (schedule.kind === "timed") {
    return schedule.timeZone ?? getEffectiveTimeZone();
  }
  return getEffectiveTimeZone();
}

export function scheduleDatesFromDraft(draft: GridEventDraft) {
  const { schedule } = draft.values;

  if (schedule.kind === "allDay") {
    return {
      startDate: dayjs(schedule.start).toYearMonthDayString(),
      endDate: dayjs(schedule.end).toYearMonthDayString(),
    };
  }

  const timeZone = schedule.timeZone ?? getEffectiveTimeZone();
  return {
    startDate: formatInstantInTimeZone(schedule.start, timeZone),
    endDate: formatInstantInTimeZone(schedule.end, timeZone),
  };
}

// The draft renders its own recurrence preview separately (Draft.tsx's
// getRecurringDraftPreviews), but the *saved* sibling occurrences of the
// series being edited still come through the normal week query and render
// on their own - unaffected by an in-progress edit to the shared rule. Once
// the user has actually changed the recurrence (weekdays, frequency, until,
// or cleared it), some of those siblings are stale, so the draft's own
// previews replace them. Null whenever recurrence hasn't been touched (the
// draft's "preserve" kind), so dragging/editing non-recurrence fields never
// hides anything.
//
// A rules change saves as "this and following" (recurrence-scope-decision),
// so only siblings from the edited occurrence on change. Earlier ones keep
// the old rule and stay visible, matching the previews, which only run
// forward from the draft. `from` is that cutoff; null means the whole series
// (turning Repeat off detaches the event from the entire series).
export type SuppressedSeries = { seriesId: string; from: string | null };

export function suppressedSeriesForDraft(
  draft: GridEventDraft | null,
): SuppressedSeries | null {
  if (draft?.kind !== "edit") return null;
  if (draft.values.recurrence.kind === "preserve") return null;

  const { recurrence } = draft.source;
  const seriesId =
    recurrence.kind === "occurrence"
      ? recurrence.seriesId
      : recurrence.kind === "series"
        ? draft.source.id
        : null;
  if (!seriesId) return null;

  const from =
    draft.values.recurrence.kind === "series"
      ? draft.source.schedule.start
      : null;
  return { seriesId, from };
}

export function isSuppressedByDraft(
  event: { recurrence?: { eventId?: string | null } | null; startDate: string },
  suppressed: SuppressedSeries | null,
): boolean {
  if (!suppressed) return false;
  if (event.recurrence?.eventId !== suppressed.seriesId) return false;
  if (suppressed.from === null) return true;
  return !dayjs(event.startDate).isBefore(dayjs(suppressed.from));
}

export function patchGridDraftFields(
  current: GridEventDraft,
  patch: Partial<
    Pick<
      GridEventDraft["values"],
      "title" | "description" | "location" | "color" | "attendees"
    >
  >,
): GridEventDraft {
  // Branching on kind keeps create/edit values correlated with the
  // discriminant (a shared spread widens recurrence across both shapes).
  if (current.kind === "create") {
    return {
      ...current,
      values: applyDraftFieldPatch(current.values, patch),
    };
  }
  return {
    ...current,
    values: applyDraftFieldPatch(current.values, patch),
  };
}

const applyDraftFieldPatch = <
  T extends Pick<
    GridEventDraft["values"],
    "title" | "description" | "location" | "color" | "attendees"
  >,
>(
  values: T,
  patch: Partial<
    Pick<
      GridEventDraft["values"],
      "title" | "description" | "location" | "color" | "attendees"
    >
  >,
): T => ({
  ...values,
  ...(patch.title !== undefined ? { title: patch.title } : {}),
  ...(patch.description !== undefined
    ? { description: patch.description }
    : {}),
  ...(patch.location !== undefined ? { location: patch.location } : {}),
  ...(patch.color !== undefined ? { color: patch.color } : {}),
  ...(patch.attendees !== undefined ? { attendees: patch.attendees } : {}),
});

// Guest membership is keyed by email and providers treat emails
// case-insensitively (see uniqueAttendeeEmails in core), so "did the guest
// set change" is lower-cased email-set inequality — displayName drift never
// counts as an edit (the editor cannot change names).
const attendeeEmailSet = (
  attendees: ReadonlyArray<Pick<AttendeeInput, "email">>,
): Set<string> => new Set(attendees.map(({ email }) => email.toLowerCase()));

const attendeeEmailSetsEqual = (
  a: ReadonlyArray<Pick<AttendeeInput, "email">>,
  b: ReadonlyArray<Pick<AttendeeInput, "email">>,
): boolean => {
  const setA = attendeeEmailSet(a);
  const setB = attendeeEmailSet(b);
  return setA.size === setB.size && [...setA].every((email) => setB.has(email));
};

/**
 * True when the draft carries a guest edit that actually changes membership:
 * against the source event's guest list for an edit draft, against the empty
 * set for a create draft. An untouched draft (no `attendees` key) is never a
 * guest change.
 */
export function gridDraftGuestsChanged(draft: GridEventDraft): boolean {
  const edited = draft.values.attendees;
  if (edited === undefined) return false;
  if (draft.kind === "create") return edited.length > 0;

  const source =
    draft.source.content.kind === "details"
      ? (draft.source.content.attendees ?? [])
      : [];
  return !attendeeEmailSetsEqual(edited, source);
}

/**
 * Drops the draft's guest edit, returning it to "not editing guests" so the
 * save omits `content.attendees` entirely (preserve semantics).
 */
export function withoutGuestEdit(draft: GridEventDraft): GridEventDraft {
  if (draft.values.attendees === undefined) return draft;
  // Branching on kind keeps create/edit values correlated with the
  // discriminant (see replaceGridDraftSchedule above).
  if (draft.kind === "create") {
    const { attendees: _dropped, ...values } = draft.values;
    return { ...draft, values };
  }
  const { attendees: _dropped, ...values } = draft.values;
  return { ...draft, values };
}

// Details content from either side of the wire: the read-shaped
// Event["content"] or the stricter write-input content (whose attendee
// entries carry no responseStatus). The helpers below only touch the fields
// the two shapes share.
type DetailsContentSource =
  | Extract<Event["content"], { kind: "details" }>
  | CreateEventInput["content"];

// Event["content"].location is nullable/optional (a provider-sourced event
// may never have set one, and older local records predate the field
// entirely), but every editable-content consumer (draft values, replay
// payloads sent to mutations.replace/create) needs a definite string. Shared
// so every read of a stored event's location defaults it the same way -
// also used by useUndoRedo.ts's replay/comparison paths.
export const detailsLocation = (content: DetailsContentSource): string =>
  detailsLocationForUndo(content);

// Wire-boundary attendee pick: only a genuine guest edit may cross. Replay
// flows (undo/redo, snapshot restore in useUndoRedo) deliberately funnel a
// full read-side Event["content"] through the write input type, so their
// attendee entries carry responseStatus as excess structure — those must
// keep today's preserve semantics (drop the key: the strict
// AttendeeInputSchema would reject them, and a replayed non-organizer edit
// must not start tripping sync's organizer guard). A genuine guest-edit
// input's entries never carry responseStatus; they are re-picked to the
// exact input shape so no excess key can leak onto the wire.
const intendedAttendeeInputs = (
  attendees: ReadonlyArray<Attendee | AttendeeInput> | undefined,
): readonly AttendeeInput[] | undefined => {
  if (attendees === undefined) return undefined;
  const isGenuineGuestEdit = attendees.every(
    (attendee) => !("responseStatus" in attendee),
  );
  if (!isGenuineGuestEdit) return undefined;
  return attendees.map(({ email, displayName }) => ({ email, displayName }));
};

// The write contracts (CreateEventInputSchema/ReplaceEventInputSchema) accept
// only the editable subset via a strict content schema; a read-shaped
// Event["content"] also carries provider-sourced organizer/attendees/
// conference/colorHex (added for the read side by #2555). A spread bypasses
// TypeScript's excess-property checks, so this runtime pick is the only thing
// that keeps a replayed/round-tripped event from failing that strict schema.
// Preserves color's absent-vs-null distinction: omitted leaves sync's color
// alone, null clears it (see EditableContentSchema's comment) - a spread of
// `color` would already do this correctly, this mirrors that.
// Attendees cross only for genuine guest edits (see intendedAttendeeInputs);
// omitted means "not editing guests" and preserves the provider list.
export const editableContent = (content: DetailsContentSource) => {
  const attendees = intendedAttendeeInputs(content.attendees);
  return {
    kind: "details" as const,
    title: content.title,
    description: content.description,
    location: detailsLocation(content),
    ...(content.color !== undefined ? { color: content.color } : {}),
    ...(attendees !== undefined ? { attendees } : {}),
  };
};

const editableDetailsFromEvent = (
  event: Event,
): {
  title: string;
  description: string;
  location: string;
  color: EventColorSlot | null;
} => {
  if (event.content.kind !== "details") {
    return { title: "", description: "", location: "", color: null };
  }
  return {
    title: event.content.title,
    description: event.content.description,
    location: detailsLocation(event.content),
    color: event.content.color ?? null,
  };
};

// Local, not toISOString: all-day draft Dates are local midnight, so a UTC
// rendering would shift the day for any non-UTC viewer.
const toDateOnlyString = (date: Date) =>
  inEffectiveTimeZone(date).toYearMonthDayString();
