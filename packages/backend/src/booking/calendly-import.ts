import { z } from "zod/v4";
import { Logger } from "@core/logger/winston.logger";
import {
  BOOKING_BUFFER_MINUTES,
  BOOKING_DURATION_MINUTES,
  BOOKING_GUEST_QUESTION_MAX_LENGTH,
  BOOKING_MAX_MEETING_TYPES,
  BOOKING_MEETING_LOCATION_MAX_LENGTH,
  BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH,
  type BookingBufferMinutes,
  type BookingDurationMinutes,
  defaultMeetingTypeLabel,
  type IsoWeekday,
  LocalTimeOfDaySchema,
  localTimeToMinutes,
  WeeklyAvailabilitySchema,
} from "@core/types/booking.contracts";
import {
  type CalendlyImportResult,
  CalendlyImportResultSchema,
  calendlyProfileSlug,
} from "@core/types/calendly-import.contracts";
import { TimeZoneSchema } from "@core/types/domain-primitives";
import { bookingError } from "@backend/booking/booking.error";

const logger = Logger("app:booking.calendly-import");

const CALENDLY_API_URL = "https://api.calendly.com";

/*
 * Calendly's v2 API shapes, read loosely: only the fields the import maps,
 * and anything unexpected becomes "not imported" instead of an error.
 */
const CalendlyUserSchema = z.object({
  resource: z.object({
    uri: z.string(),
    timezone: z.string().nullish(),
  }),
});

const CalendlyLocationSchema = z.object({
  kind: z.string(),
  location: z.string().nullish(),
  phone_number: z.string().nullish(),
});

const CalendlyQuestionSchema = z.object({
  name: z.string(),
  type: z.string(),
  position: z.number().nullish(),
  enabled: z.boolean().nullish(),
});

const CalendlyEventTypeSchema = z.object({
  name: z.string(),
  active: z.boolean().nullish(),
  kind: z.string().nullish(),
  type: z.string().nullish(),
  pooling_type: z.string().nullish(),
  deleted_at: z.string().nullish(),
  position: z.number().nullish(),
  duration: z.number(),
  before_buffer: z.number().nullish(),
  after_buffer: z.number().nullish(),
  locations: z.array(CalendlyLocationSchema).nullish().catch(null),
  custom_questions: z.array(CalendlyQuestionSchema).nullish().catch(null),
});
export type CalendlyEventType = z.infer<typeof CalendlyEventTypeSchema>;

const CalendlyEventTypesSchema = z.object({
  collection: z.array(z.unknown()),
});

const CalendlyIntervalSchema = z.object({ from: z.string(), to: z.string() });

const CalendlyScheduleSchema = z.object({
  default: z.boolean().nullish(),
  timezone: z.string().nullish(),
  rules: z
    .array(
      z.object({
        type: z.string(),
        wday: z.string().nullish(),
        intervals: z.array(CalendlyIntervalSchema).nullish(),
      }),
    )
    .nullish(),
});
export type CalendlySchedule = z.infer<typeof CalendlyScheduleSchema>;

const CalendlySchedulesSchema = z.object({
  collection: z.array(z.unknown()),
});

const ISO_WEEKDAY_BY_NAME: Record<string, IsoWeekday> = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 7,
};

/** The closest length Compass offers; a tie goes to the longer one. */
export function nearestDuration(minutes: number): BookingDurationMinutes {
  let best: BookingDurationMinutes = BOOKING_DURATION_MINUTES[0];
  for (const option of BOOKING_DURATION_MINUTES) {
    if (Math.abs(option - minutes) <= Math.abs(best - minutes)) {
      best = option;
    }
  }
  return best;
}

/** The smallest buffer that covers Calendly's, capped at the longest one. */
export function bufferAtLeast(minutes: number): BookingBufferMinutes {
  return (
    BOOKING_BUFFER_MINUTES.find((option) => option >= minutes) ??
    BOOKING_BUFFER_MINUTES[BOOKING_BUFFER_MINUTES.length - 1] ??
    0
  );
}

const isOneOnOne = (type: CalendlyEventType): boolean =>
  type.active !== false &&
  !type.deleted_at &&
  (type.kind == null || type.kind === "solo") &&
  (type.type == null || type.type === "StandardEventType") &&
  type.pooling_type == null;

const clip = (text: string, max: number): string =>
  text.trim().slice(0, max).trim();

/** A place or phone number guests come to. Video and "ask the guest" map to none. */
function locationOf(type: CalendlyEventType): string | null {
  const first = type.locations?.[0];
  if (!first) return null;
  const value =
    first.kind === "physical" || first.kind === "custom"
      ? first.location
      : first.kind === "inbound_call"
        ? first.phone_number
        : null;
  const text = value ? clip(value, BOOKING_MEETING_LOCATION_MAX_LENGTH) : "";
  return text === "" ? null : text;
}

/** The first enabled free-text question; Compass asks one. */
function questionOf(type: CalendlyEventType): string | null {
  const question = [...(type.custom_questions ?? [])]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .find(
      (q) =>
        q.enabled !== false &&
        (q.type === "string" || q.type === "text") &&
        q.name.trim() !== "",
    );
  return question
    ? clip(question.name, BOOKING_GUEST_QUESTION_MAX_LENGTH)
    : null;
}

/** Calendly writes the end of the day as "24:00"; Compass stops at 23:59. */
const toLocalTime = (time: string): string | null => {
  const value = time === "24:00" ? "23:59" : time;
  return LocalTimeOfDaySchema.safeParse(value).success ? value : null;
};

const fromMinutes = (total: number): string =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** Weekly rules only: Compass has no date overrides. Overlaps are merged. */
export function weeklyHoursOf(schedule: CalendlySchedule | undefined) {
  const byDay = new Map<IsoWeekday, Array<[number, number]>>();
  for (const rule of schedule?.rules ?? []) {
    if (rule.type !== "wday" || !rule.wday) continue;
    const weekday = ISO_WEEKDAY_BY_NAME[rule.wday.toLowerCase()];
    if (!weekday) continue;
    for (const interval of rule.intervals ?? []) {
      const start = toLocalTime(interval.from);
      const end = toLocalTime(interval.to);
      if (!start || !end) continue;
      const range: [number, number] = [
        localTimeToMinutes(start),
        localTimeToMinutes(end),
      ];
      if (range[1] <= range[0]) continue;
      byDay.set(weekday, [...(byDay.get(weekday) ?? []), range]);
    }
  }

  const intervals = [...byDay.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([weekday, ranges]) => {
      const merged: Array<[number, number]> = [];
      for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
        const last = merged[merged.length - 1];
        if (last && start <= last[1]) last[1] = Math.max(last[1], end);
        else merged.push([start, end]);
      }
      return merged.map(([start, end]) => ({
        weekday,
        start: fromMinutes(start),
        end: fromMinutes(end),
      }));
    });
  return WeeklyAvailabilitySchema.parse(intervals);
}

/** Map what Calendly returned to a Meeting page draft. Pure. */
export function mapCalendlyImport(input: {
  userTimeZone: string | null | undefined;
  eventTypes: readonly unknown[];
  schedules: readonly unknown[];
}): CalendlyImportResult {
  const parsed = input.eventTypes.flatMap((raw) => {
    const result = CalendlyEventTypeSchema.safeParse(raw);
    return result.success ? [result.data] : [];
  });
  const active = parsed
    .filter((type) => type.active !== false && !type.deleted_at)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const oneOnOne = active.filter(isOneOnOne);
  const imported = oneOnOne.slice(0, BOOKING_MAX_MEETING_TYPES);
  const skippedEventTypes = active
    .filter((type) => !imported.includes(type))
    .map((type) => type.name);

  const schedules = input.schedules.flatMap((raw) => {
    const result = CalendlyScheduleSchema.safeParse(raw);
    return result.success ? [result.data] : [];
  });
  const schedule = schedules.find((s) => s.default === true) ?? schedules[0];
  const timeZone =
    TimeZoneSchema.safeParse(schedule?.timezone).data ??
    TimeZoneSchema.safeParse(input.userTimeZone).data ??
    null;

  const first = imported[0];
  const buffer = Math.max(
    0,
    ...imported.map((type) =>
      Math.max(type.before_buffer ?? 0, type.after_buffer ?? 0),
    ),
  );

  return CalendlyImportResultSchema.parse({
    meetingTypes: imported.map((type) => {
      const durationMinutes = nearestDuration(type.duration);
      const label = clip(type.name, BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH);
      return {
        label: label === "" ? defaultMeetingTypeLabel(durationMinutes) : label,
        durationMinutes,
        calendlyDurationMinutes: Math.max(1, Math.round(type.duration)),
      };
    }),
    skippedEventTypes,
    weeklyAvailability: weeklyHoursOf(schedule),
    timeZone,
    meetingBufferMinutes: bufferAtLeast(buffer),
    meetingLocation: first ? locationOf(first) : null,
    guestQuestion: first ? questionOf(first) : null,
  });
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

const TOKEN_REJECTED =
  "Calendly didn't accept that token. Check that you copied all of it and try again.";
const CALENDLY_UNREACHABLE = "Could not reach Calendly. Try again in a minute.";

async function getCalendly(
  fetchFn: FetchFn,
  token: string,
  path: string,
): Promise<unknown> {
  // Log the endpoint only: the query carries the Calendly user's URI.
  const endpoint = path.split("?")[0];
  let response: Response;
  try {
    response = await fetchFn(`${CALENDLY_API_URL}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    logger.warn(`Calendly ${endpoint} request failed: ${String(error)}`);
    throw bookingError("IMPORT_UNAVAILABLE", CALENDLY_UNREACHABLE);
  }
  if (response.status === 401 || response.status === 403) {
    throw bookingError("INVALID_INPUT", TOKEN_REJECTED);
  }
  if (!response.ok) {
    logger.warn(`Calendly ${endpoint} returned ${response.status}`);
    throw bookingError("IMPORT_UNAVAILABLE", CALENDLY_UNREACHABLE);
  }
  return response.json();
}

/**
 * A shape we can't read is our bug, not Calendly being down, so it is logged
 * as an error (and reaches error tracking) instead of passing silently as
 * "could not reach Calendly".
 */
function unexpectedShape(endpoint: string, error: z.ZodError) {
  const paths = error.issues.map((issue) => issue.path.join(".") || "(root)");
  logger.error(
    `Calendly ${endpoint} response did not match the import schema at: ${paths.join(", ")}`,
  );
  return bookingError("IMPORT_UNAVAILABLE", CALENDLY_UNREACHABLE);
}

const CALENDLY_PUBLIC_URL = "https://calendly.com";
const LINK_NOT_CALENDLY =
  "Paste your Calendly page link, like calendly.com/yourname.";
const LINK_NOT_FOUND =
  "We couldn't find that Calendly page. Check the link and try again.";
const LINK_EMPTY =
  "That Calendly page has no public meeting types to bring over.";

/**
 * Read the meeting types a public Calendly page shows, from the same data
 * the page itself loads. No login, so no hours, buffers or questions: those
 * stay as the form has them. The endpoint is Calendly's, undocumented, so it
 * is read loosely and a surprise reads as "could not reach Calendly".
 */
export async function importFromCalendlyLink(
  link: string,
  fetchFn: FetchFn = fetch,
): Promise<CalendlyImportResult> {
  const slug = calendlyProfileSlug(link);
  if (!slug) throw bookingError("INVALID_INPUT", LINK_NOT_CALENDLY);

  let response: Response;
  try {
    response = await fetchFn(
      `${CALENDLY_PUBLIC_URL}/api/booking/profiles/${encodeURIComponent(slug)}/event_types`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch (error) {
    logger.warn(`Calendly public event types request failed: ${String(error)}`);
    throw bookingError("IMPORT_UNAVAILABLE", CALENDLY_UNREACHABLE);
  }
  if (response.status === 404) {
    throw bookingError("INVALID_INPUT", LINK_NOT_FOUND);
  }
  if (!response.ok) {
    logger.warn(`Calendly public event types returned ${response.status}`);
    throw bookingError("IMPORT_UNAVAILABLE", CALENDLY_UNREACHABLE);
  }

  const body = z.array(z.unknown()).safeParse(await response.json());
  if (!body.success) {
    throw unexpectedShape("public event types", body.error);
  }
  const result = mapCalendlyImport({
    userTimeZone: null,
    eventTypes: body.data,
    schedules: [],
  });
  if (result.meetingTypes.length === 0) {
    throw bookingError("INVALID_INPUT", LINK_EMPTY);
  }
  return result;
}

/**
 * Read the token owner's event types and default weekly hours from Calendly.
 * The token is used for these reads only and never stored or logged.
 */
export async function importFromCalendly(
  token: string,
  fetchFn: FetchFn = fetch,
): Promise<CalendlyImportResult> {
  const me = CalendlyUserSchema.safeParse(
    await getCalendly(fetchFn, token, "/users/me"),
  );
  if (!me.success) {
    throw unexpectedShape("/users/me", me.error);
  }
  const user = encodeURIComponent(me.data.resource.uri);

  const eventTypes = CalendlyEventTypesSchema.safeParse(
    await getCalendly(
      fetchFn,
      token,
      `/event_types?user=${user}&active=true&count=100&sort=position:asc`,
    ),
  );
  if (!eventTypes.success) {
    throw unexpectedShape("/event_types", eventTypes.error);
  }

  // Hours are a bonus: a token without availability access still brings types.
  let schedules: readonly unknown[] = [];
  try {
    const result = CalendlySchedulesSchema.safeParse(
      await getCalendly(
        fetchFn,
        token,
        `/user_availability_schedules?user=${user}`,
      ),
    );
    if (result.success) {
      schedules = result.data.collection;
    } else {
      logger.warn(
        "Calendly /user_availability_schedules did not match the import schema; importing types without hours",
      );
    }
  } catch {
    schedules = [];
  }

  return mapCalendlyImport({
    userTimeZone: me.data.resource.timezone,
    eventTypes: eventTypes.data.collection,
    schedules,
  });
}
