import { z } from "zod/v4";
import { OfferedWindowsSchema } from "@core/booking/availability-message";
import { nauticalSlugFromSeed } from "@core/booking/nautical-slug";
import { BookingBrandingSchema } from "@core/types/booking-branding.contracts";
import {
  CalendarConferenceSchema,
  createsGoogleMeetFromConference,
} from "@core/types/calendar.contracts";
import {
  CalendarIdSchema,
  DateTimeSchema,
  type TimeZone,
  TimeZoneSchema,
} from "@core/types/domain-primitives";
import { AttendeeResponseStatusSchema } from "@core/types/event-attendance.contracts";
import { CalendarFreshnessIssueReasonSchema } from "@core/types/sync/availability.contracts";
import { ConnectionStateSchema } from "@core/types/sync/connection.contracts";
import { ProviderKindSchema } from "@core/types/sync/identity.contracts";
import { ObjectIdStringSchema } from "@core/types/type.utils";

export const BOOKING_RESERVED_SLUGS = [
  "week",
  "day",
  "life",
  "auth",
  "api",
  "cleanup",
  "book",
  "meet",
  "cancel",
  "reschedule",
  "confirmed",
  "p",
  "settings",
  "admin",
  "login",
  "logout",
  "signup",
  "invite",
  "calendar",
] as const;

export type BookingReservedSlug = (typeof BOOKING_RESERVED_SLUGS)[number];

export const BOOKING_MAX_HORIZON_DAYS = 60;
/** Hours in the longest bookable horizon; notice beyond this can never yield a slot. */
export const BOOKING_MAX_MIN_NOTICE_HOURS = BOOKING_MAX_HORIZON_DAYS * 24;

/** Minutes a host can keep free on both sides of every busy interval. */
export const BOOKING_BUFFER_MINUTES = [0, 5, 10, 15, 30] as const;
export const BookingBufferMinutesSchema = z.literal(BOOKING_BUFFER_MINUTES);
export type BookingBufferMinutes = z.infer<typeof BookingBufferMinutesSchema>;

/** Highest daily booking limit a host can pick. */
export const BOOKING_MAX_DAILY_BOOKING_LIMIT = 10;
/** Most bookings per host-local day; null means no limit. */
export const BookingDailyLimitSchema = z
  .number()
  .int()
  .positive()
  .max(BOOKING_MAX_DAILY_BOOKING_LIMIT)
  .nullable();
export type BookingDailyLimit = z.infer<typeof BookingDailyLimitSchema>;

/** Most time-off ranges a host can keep. */
export const BOOKING_MAX_TIME_OFF_RANGES = 20;

const BookingLocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Use a date like 2027-01-31" })
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    },
    { message: "Use a real date" },
  );

/**
 * Days off, inclusive, as dates in the page's time zone. Nobody can book
 * any time on those days. Stored as `timeOff`, not the removed
 * `dateOverrides`, so leftover override data never comes back into effect.
 */
export const BookingTimeOffRangeSchema = z
  .strictObject({
    start: BookingLocalDateSchema,
    end: BookingLocalDateSchema,
  })
  .refine((range) => range.end >= range.start, {
    message: "End date is before start date",
    path: ["end"],
  });
export type BookingTimeOffRange = z.infer<typeof BookingTimeOffRangeSchema>;

export const BookingTimeOffSchema = z
  .array(BookingTimeOffRangeSchema)
  .max(BOOKING_MAX_TIME_OFF_RANGES)
  .readonly();
export type BookingTimeOff = z.infer<typeof BookingTimeOffSchema>;

export const BOOKING_GUEST_QUESTION_MAX_LENGTH = 120;
/**
 * One question the host asks every guest. It labels the guest's notes field,
 * so the answer travels as `notes`. Blank means no question ("Notes").
 */
export const BookingGuestQuestionSchema = z
  .string()
  .trim()
  .max(BOOKING_GUEST_QUESTION_MAX_LENGTH, {
    message: `Use ${BOOKING_GUEST_QUESTION_MAX_LENGTH} characters or fewer`,
  })
  .transform((question) => (question === "" ? null : question))
  .nullable();
export type BookingGuestQuestion = z.infer<typeof BookingGuestQuestionSchema>;

export const BOOKING_MEETING_LOCATION_MAX_LENGTH = 200;
/**
 * Where an in-person or phone meeting happens (an address, a phone number).
 * When set, bookings skip the video link and the calendar event carries it as
 * its location. Blank means none (video when the destination can mint one).
 */
export const BookingMeetingLocationSchema = z
  .string()
  .trim()
  .max(BOOKING_MEETING_LOCATION_MAX_LENGTH, {
    message: `Use ${BOOKING_MEETING_LOCATION_MAX_LENGTH} characters or fewer`,
  })
  .transform((location) => (location === "" ? null : location))
  .nullable();
export type BookingMeetingLocation = z.infer<
  typeof BookingMeetingLocationSchema
>;

export const BOOKING_AFTER_BOOKING_URL_MAX_LENGTH = 500;

/**
 * Optional page the confirmation sends guests to next (an intake form, a
 * payment link). https only, so a saved value can never be a script URL.
 */
export const BookingAfterBookingUrlSchema = z
  .string()
  .trim()
  .max(BOOKING_AFTER_BOOKING_URL_MAX_LENGTH, {
    message: `Use ${BOOKING_AFTER_BOOKING_URL_MAX_LENGTH} characters or fewer`,
  })
  .refine(
    (value) => {
      if (value === "") return true;
      const url = URL.parse(value);
      return url !== null && url.protocol === "https:" && url.hostname !== "";
    },
    { message: "Use a full link that starts with https://" },
  )
  .transform((value) => (value === "" ? null : value))
  .nullable();
export type BookingAfterBookingUrl = z.infer<
  typeof BookingAfterBookingUrlSchema
>;

/**
 * A one-time link's secret (`?once=` on the guest URL). It opens the page
 * even while it is off, and the first booking through it uses it up.
 */
export const BookingOneTimeTokenSchema = z.string().trim().min(1).max(128);

/** Optional times to offer: the link then books only inside them. */
export const CreateBookingOneTimeLinkInputSchema = z.strictObject({
  windows: OfferedWindowsSchema.optional(),
});
export type CreateBookingOneTimeLinkInput = z.infer<
  typeof CreateBookingOneTimeLinkInputSchema
>;

export const CreateBookingOneTimeLinkResponseSchema = z.strictObject({
  url: z.url(),
});
export type CreateBookingOneTimeLinkResponse = z.infer<
  typeof CreateBookingOneTimeLinkResponseSchema
>;

export const BookingPageIdSchema =
  ObjectIdStringSchema.brand<"BookingPageId">();
export type BookingPageId = z.infer<typeof BookingPageIdSchema>;

export const BookingUserIdSchema =
  ObjectIdStringSchema.brand<"BookingUserId">();
export type BookingUserId = z.infer<typeof BookingUserIdSchema>;

export const BookingReservationIdSchema =
  ObjectIdStringSchema.brand<"BookingReservationId">();
export type BookingReservationId = z.infer<typeof BookingReservationIdSchema>;

export const BookingSlugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/, {
    message: "Use 3 to 32 lowercase letters, digits, or hyphens",
  })
  .refine((slug) => !slug.includes("--"), {
    message: "Use 3 to 32 lowercase letters, digits, or hyphens",
  })
  .refine(
    (slug) => !BOOKING_RESERVED_SLUGS.includes(slug as BookingReservedSlug),
    { message: "Slug is reserved" },
  );
export type BookingSlug = z.infer<typeof BookingSlugSchema>;

/**
 * Meeting lengths a page can offer, ascending. The one owner of the set: the
 * schema that validates a saved duration, the longest-meeting bound that sizes
 * reservation overlap scans, and the web picker all derive from this list, so
 * adding a length cannot leave one of them behind.
 */
export const BOOKING_DURATION_MINUTES = [15, 20, 30, 45, 60, 90, 120] as const;

export const BookingDurationMinutesSchema = z.literal(BOOKING_DURATION_MINUTES);
export type BookingDurationMinutes = z.infer<
  typeof BookingDurationMinutesSchema
>;

/** Longest meeting a page can offer; bounds reservation overlap scans. */
export const BOOKING_MAX_DURATION_MINUTES = Math.max(
  ...BOOKING_DURATION_MINUTES,
);

/** A page offers one to three meeting types. */
export const BOOKING_MAX_MEETING_TYPES = 3;
export const BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH = 40;
/** Type #1 of a page saved before meeting types existed. */
export const BOOKING_DEFAULT_MEETING_TYPE_ID = "default";

export const BookingMeetingTypeIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9-]{1,32}$/, { message: "Invalid meeting type id" });
export type BookingMeetingTypeId = z.infer<typeof BookingMeetingTypeIdSchema>;

export const MeetPaymentPriceSchema = z.strictObject({
  amountMinor: z.number().int().min(50).max(99999999),
  currency: z.literal("usd"),
});
export type MeetPaymentPrice = z.infer<typeof MeetPaymentPriceSchema>;
export const BOOKING_CANCELLATION_POLICY_MAX_LENGTH = 280;

/** A meeting type asks at most five extra questions at booking. */
export const BOOKING_MAX_GUEST_QUESTIONS = 5;
export const BOOKING_MAX_GUEST_QUESTION_OPTIONS = 10;
export const BOOKING_GUEST_QUESTION_OPTION_MAX_LENGTH = 60;
export const BOOKING_SHORT_ANSWER_MAX_LENGTH = 200;
export const BOOKING_LONG_ANSWER_MAX_LENGTH = 2000;

export const BookingGuestQuestionKindSchema = z.enum([
  "short",
  "long",
  "choice",
]);
export type BookingGuestQuestionKind = z.infer<
  typeof BookingGuestQuestionKindSchema
>;

export const BookingGuestQuestionIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9-]{1,32}$/, { message: "Invalid question id" });

/**
 * An extra question a meeting type asks its guests. Answers are saved with
 * the booking and shown to the host only.
 */
export const BookingMeetingTypeQuestionSchema = z
  .strictObject({
    id: BookingGuestQuestionIdSchema,
    label: z
      .string()
      .trim()
      .min(1, { message: "Add a question" })
      .max(BOOKING_GUEST_QUESTION_MAX_LENGTH, {
        message: `Use ${BOOKING_GUEST_QUESTION_MAX_LENGTH} characters or fewer`,
      }),
    kind: BookingGuestQuestionKindSchema,
    required: z.boolean(),
    options: z
      .array(
        z
          .string()
          .trim()
          .min(1, { message: "Remove empty choices" })
          .max(BOOKING_GUEST_QUESTION_OPTION_MAX_LENGTH, {
            message: `Use ${BOOKING_GUEST_QUESTION_OPTION_MAX_LENGTH} characters or fewer`,
          }),
      )
      .max(BOOKING_MAX_GUEST_QUESTION_OPTIONS)
      .readonly()
      .optional(),
  })
  .superRefine((question, ctx) => {
    const options = question.options ?? [];
    if (question.kind === "choice") {
      if (options.length < 2) {
        ctx.addIssue({
          code: "custom",
          message: "Add at least two choices",
          path: ["options"],
        });
      }
      if (new Set(options).size !== options.length) {
        ctx.addIssue({
          code: "custom",
          message: "Choices must be different",
          path: ["options"],
        });
      }
    } else if (options.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: "Only multiple choice questions have choices",
        path: ["options"],
      });
    }
  });
export type BookingMeetingTypeQuestion = z.infer<
  typeof BookingMeetingTypeQuestionSchema
>;

export const BookingMeetingTypeQuestionsSchema = z
  .array(BookingMeetingTypeQuestionSchema)
  .max(BOOKING_MAX_GUEST_QUESTIONS)
  .readonly()
  .refine(
    (questions) =>
      new Set(questions.map((q) => q.id)).size === questions.length,
    {
      message: "Question ids must be unique",
    },
  );
export type BookingMeetingTypeQuestions = z.infer<
  typeof BookingMeetingTypeQuestionsSchema
>;

export const BookingMeetingTypeSchema = z.strictObject({
  id: BookingMeetingTypeIdSchema,
  label: z
    .string()
    .trim()
    .min(1, { message: "Add a name" })
    .max(BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH, {
      message: `Use ${BOOKING_MEETING_TYPE_LABEL_MAX_LENGTH} characters or fewer`,
    }),
  durationMinutes: BookingDurationMinutesSchema,
  paymentPrice: MeetPaymentPriceSchema.optional(),
  /** Shown to the guest before they pay. Absent means none. */
  cancellationPolicy: z
    .string()
    .trim()
    .min(1)
    .max(BOOKING_CANCELLATION_POLICY_MAX_LENGTH, {
      message: `Use ${BOOKING_CANCELLATION_POLICY_MAX_LENGTH} characters or fewer`,
    })
    .optional(),

  /** Extra questions for guests. Absent means none. */
  questions: BookingMeetingTypeQuestionsSchema.optional(),

  /** Left off the public page. Its own `?type=` link still books it. */
  hidden: z.boolean().optional(),
});
export type BookingMeetingType = z.infer<typeof BookingMeetingTypeSchema>;

export const BookingMeetingTypesSchema = z
  .array(BookingMeetingTypeSchema)
  .min(1)
  .max(BOOKING_MAX_MEETING_TYPES)
  .readonly()
  .refine(
    (types) => new Set(types.map((type) => type.id)).size === types.length,
    { message: "Meeting type ids must be unique" },
  )
  .refine((types) => types.some((type) => !type.hidden), {
    message: "Keep at least one meeting type on your page",
  });
export type BookingMeetingTypes = z.infer<typeof BookingMeetingTypesSchema>;

export const defaultMeetingTypeLabel = (
  durationMinutes: BookingDurationMinutes,
): string => `${durationMinutes} min meeting`;

export const defaultMeetingTypes = (
  durationMinutes: BookingDurationMinutes,
): BookingMeetingTypes => [
  {
    id: BOOKING_DEFAULT_MEETING_TYPE_ID,
    label: defaultMeetingTypeLabel(durationMinutes),
    durationMinutes,
  },
];

/**
 * Read-time migration: a page saved with only `durationMinutes` offers that
 * duration as type #1. Every reader goes through here, never through
 * `meetingTypes` directly.
 */
export const resolveBookingMeetingTypes = (page: {
  durationMinutes: BookingDurationMinutes;
  meetingTypes?: BookingMeetingTypes | undefined;
}): BookingMeetingTypes =>
  page.meetingTypes && page.meetingTypes.length > 0
    ? page.meetingTypes
    : defaultMeetingTypes(page.durationMinutes);

/** The requested type, or type #1 when the id is missing or unknown. */
export const resolveBookingMeetingType = (
  types: BookingMeetingTypes,
  id: string | undefined,
): BookingMeetingType => {
  const first = types[0];
  if (!first) {
    throw new Error("A meeting page needs at least one meeting type");
  }
  return types.find((type) => type.id === id) ?? first;
};

/** Resolve stored or derived types, then pick by id (type #1 if missing). */
export const resolvePageMeetingType = (
  page: {
    durationMinutes: BookingDurationMinutes;
    meetingTypes?: BookingMeetingTypes | undefined;
  },
  id: string | undefined,
): BookingMeetingType =>
  resolveBookingMeetingType(resolveBookingMeetingTypes(page), id);

/**
 * An explicit public link must never book a different type. A missing id
 * picks the first type shown on the page (hidden types are skipped).
 */
export const findPublicMeetingType = (
  types: BookingMeetingTypes,
  id: string | undefined,
): BookingMeetingType | undefined =>
  id === undefined
    ? (types.find((type) => !type.hidden) ?? types[0])
    : types.find((type) => type.id === id);

/** A default label follows its duration; a label the host typed stays put. */
export const meetingTypeWithDuration = (
  type: BookingMeetingType,
  durationMinutes: BookingDurationMinutes,
): BookingMeetingType => ({
  ...type,
  durationMinutes,
  label:
    type.label === defaultMeetingTypeLabel(type.durationMinutes)
      ? defaultMeetingTypeLabel(durationMinutes)
      : type.label,
});

const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const LocalTimeOfDaySchema = z
  .string()
  .trim()
  .regex(HH_MM_PATTERN, { message: 'Time must be "HH:mm" in 24-hour form' });
export type LocalTimeOfDay = z.infer<typeof LocalTimeOfDaySchema>;

/** "HH:mm" to minutes since local midnight. The one shared implementation. */
export const localTimeToMinutes = (time: string): number => {
  const [hoursText, minutesText] = time.split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  return hours * 60 + minutes;
};

export const IsoWeekdaySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
]);
export type IsoWeekday = z.infer<typeof IsoWeekdaySchema>;

export const WeeklyAvailabilityIntervalSchema = z
  .strictObject({
    weekday: IsoWeekdaySchema,
    start: LocalTimeOfDaySchema,
    end: LocalTimeOfDaySchema,
  })
  .refine(
    ({ start, end }) => localTimeToMinutes(end) > localTimeToMinutes(start),
    { message: "Availability end must be after start", path: ["end"] },
  );
export type WeeklyAvailabilityInterval = z.infer<
  typeof WeeklyAvailabilityIntervalSchema
>;

const localTimeRangesOverlap = (
  a: { start: string; end: string },
  b: { start: string; end: string },
): boolean => {
  const aStart = localTimeToMinutes(a.start);
  const aEnd = localTimeToMinutes(a.end);
  const bStart = localTimeToMinutes(b.start);
  const bEnd = localTimeToMinutes(b.end);
  return aStart < bEnd && bStart < aEnd;
};

const intervalsOverlap = (
  a: WeeklyAvailabilityInterval,
  b: WeeklyAvailabilityInterval,
): boolean => a.weekday === b.weekday && localTimeRangesOverlap(a, b);

export const WeeklyAvailabilitySchema = z
  .array(WeeklyAvailabilityIntervalSchema)
  .readonly()
  .superRefine((intervals, ctx) => {
    for (let i = 0; i < intervals.length; i += 1) {
      const left = intervals[i];
      if (!left) {
        continue;
      }
      for (let j = i + 1; j < intervals.length; j += 1) {
        const right = intervals[j];
        if (!right) {
          continue;
        }
        if (intervalsOverlap(left, right)) {
          ctx.addIssue({
            code: "custom",
            message: "Weekly availability intervals must not overlap",
            path: [j],
          });
        }
      }
    }
  });
export type WeeklyAvailability = z.infer<typeof WeeklyAvailabilitySchema>;

export const DEFAULT_WEEKLY_AVAILABILITY = WeeklyAvailabilitySchema.parse(
  ([1, 2, 3, 4, 5] as const).map((weekday) => ({
    weekday,
    start: "09:00",
    end: "17:00",
  })),
);

/**
 * The video link a booking gets: whatever the destination calendar mints
 * (Meet, Teams), a Zoom meeting when the host connected Zoom, or none.
 */
export const BookingConferenceSchema = z.enum([
  ...CalendarConferenceSchema.options,
  "zoom",
]);
export type BookingConference = z.infer<typeof BookingConferenceSchema>;

export const BookingPageSchema = z.strictObject({
  id: BookingPageIdSchema,
  slug: BookingSlugSchema,
  hostUserId: BookingUserIdSchema,
  enabled: z.boolean(),
  durationMinutes: BookingDurationMinutesSchema,
  meetingTypes: BookingMeetingTypesSchema.optional(),
  destinationCalendarId: CalendarIdSchema,
  blockingCalendarIds: z.array(CalendarIdSchema).min(1).readonly(),
  timeZone: TimeZoneSchema,
  weeklyAvailability: WeeklyAvailabilitySchema,
  minNoticeHours: z
    .number()
    .int()
    .nonnegative()
    .max(BOOKING_MAX_MIN_NOTICE_HOURS)
    .default(4),
  maxHorizonDays: z
    .number()
    .int()
    .positive()
    .max(BOOKING_MAX_HORIZON_DAYS)
    .default(BOOKING_MAX_HORIZON_DAYS),
  meetingBufferMinutes: BookingBufferMinutesSchema.default(0),
  dailyBookingLimit: BookingDailyLimitSchema.default(null),
  timeOff: BookingTimeOffSchema.default([]),
  guestQuestion: BookingGuestQuestionSchema.default(null),
  meetingLocation: BookingMeetingLocationSchema.default(null),
  afterBookingUrl: BookingAfterBookingUrlSchema.default(null),
  guestEmails: z.boolean().default(false),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type BookingPage = z.infer<typeof BookingPageSchema>;

export const PublicBookingPageSchema = z.strictObject({
  hostDisplayName: z.string().trim().min(1).max(256),
  durationMinutes: BookingDurationMinutesSchema,
  meetingTypes: BookingMeetingTypesSchema.optional(),
  timeZone: TimeZoneSchema,
  enabled: z.boolean(),
  maxHorizonDays: z.number().int().positive().max(BOOKING_MAX_HORIZON_DAYS),
  createsGoogleMeet: z.boolean().default(true),
  conference: BookingConferenceSchema.optional(),
  guestQuestion: BookingGuestQuestionSchema.default(null),
  meetingLocation: BookingMeetingLocationSchema.default(null),
  /** The host's color and logo; absent when they kept the Compass look. */
  branding: BookingBrandingSchema.optional(),
  /** False when a paying host removed the Compass Meetings line for guests. */
  showAttribution: z.boolean().default(true),
  /** True when the guest opened a link that offers only times the host picked. */
  offeredTimes: z.boolean().default(false),
});
export type PublicBookingPage = z.infer<typeof PublicBookingPageSchema>;

export const toPublicBookingPage = (
  page: Pick<
    BookingPage,
    "durationMinutes" | "timeZone" | "enabled" | "maxHorizonDays"
  > &
    Partial<
      Pick<BookingPage, "meetingTypes" | "guestQuestion" | "meetingLocation">
    >,
  hostDisplayName: string,
  conference: BookingConference,
): PublicBookingPage =>
  PublicBookingPageSchema.parse({
    hostDisplayName,
    durationMinutes: page.durationMinutes,
    meetingTypes: resolveBookingMeetingTypes(page),
    timeZone: page.timeZone,
    enabled: page.enabled,
    maxHorizonDays: page.maxHorizonDays,
    conference,
    createsGoogleMeet: createsGoogleMeetFromConference(conference),
    guestQuestion: page.guestQuestion ?? null,
    meetingLocation: page.meetingLocation ?? null,
  });

export const BookingReservationStatusSchema = z.enum([
  "confirmed",
  "cancelling",
  "cancelled",
]);
export type BookingReservationStatus = z.infer<
  typeof BookingReservationStatusSchema
>;

export const PublicGetBookingPageResponseSchema = PublicBookingPageSchema;
export type PublicGetBookingPageResponse = z.infer<
  typeof PublicGetBookingPageResponseSchema
>;

/** Guest IANA zone is required for rendering and logs. Availability uses the host page timezone. */
export const BookingSlotsQuerySchema = z.strictObject({
  start: DateTimeSchema,
  end: DateTimeSchema,
  timeZone: TimeZoneSchema,
  /** Missing ids default to type #1; unknown ids are rejected. */
  meetingTypeId: BookingMeetingTypeIdSchema.optional(),
  oneTimeToken: BookingOneTimeTokenSchema.optional(),
});
export type BookingSlotsQuery = z.infer<typeof BookingSlotsQuerySchema>;

export const BookingSlotSchema = z.strictObject({
  slotStart: DateTimeSchema,
  slotEnd: DateTimeSchema,
});
export type BookingSlot = z.infer<typeof BookingSlotSchema>;

export const BookingSlotsResponseSchema = z.strictObject({
  slots: z.array(BookingSlotSchema).readonly(),
  bookable: z.boolean(),
});
export type BookingSlotsResponse = z.infer<typeof BookingSlotsResponseSchema>;

export const BookingPageStatusReasonKindSchema = z.enum([
  "connection",
  "calendar",
  "billing",
]);
export type BookingPageStatusReasonKind = z.infer<
  typeof BookingPageStatusReasonKindSchema
>;

export const BookingPageStatusReasonSchema = z.strictObject({
  kind: BookingPageStatusReasonKindSchema,
  reason: z.union([
    CalendarFreshnessIssueReasonSchema,
    ConnectionStateSchema,
    z.literal("BILLING_REQUIRED"),
    z.literal("notWritable"),
  ]),
  calendarId: CalendarIdSchema.optional(),
  connectionState: ConnectionStateSchema.optional(),
  provider: ProviderKindSchema.optional(),
  accountEmail: z.string().min(1).max(320).optional(),
});
export type BookingPageStatusReason = z.infer<
  typeof BookingPageStatusReasonSchema
>;

export const BookingPageStatusResponseSchema = z.strictObject({
  bookable: z.boolean(),
  reasons: z.array(BookingPageStatusReasonSchema),
});
export type BookingPageStatusResponse = z.infer<
  typeof BookingPageStatusResponseSchema
>;

/** Same shape the guest form and public reservation service enforce. */
export const GUEST_EMAIL_MAX_LENGTH = 320;
export const GUEST_NAME_MAX_LENGTH = 256;
export const GUEST_NOTES_MAX_LENGTH = 4000;

export const GUEST_EMAIL_PATTERN = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,63}$/;

export const isGuestEmail = (email: string): boolean =>
  email.length <= GUEST_EMAIL_MAX_LENGTH && GUEST_EMAIL_PATTERN.test(email);

/** What a guest sent for one question, before the host's rules apply. */
export const BookingGuestAnswerInputSchema = z.strictObject({
  questionId: BookingGuestQuestionIdSchema,
  value: z.string().max(BOOKING_LONG_ANSWER_MAX_LENGTH),
});
export type BookingGuestAnswerInput = z.infer<
  typeof BookingGuestAnswerInputSchema
>;

/**
 * One saved answer. The question's wording is copied in so a later edit to
 * the question never changes what the guest was asked.
 */
export const BookingGuestAnswerSchema = z.strictObject({
  question: z.string().trim().min(1).max(BOOKING_GUEST_QUESTION_MAX_LENGTH),
  answer: z.string().trim().min(1).max(BOOKING_LONG_ANSWER_MAX_LENGTH),
});
export type BookingGuestAnswer = z.infer<typeof BookingGuestAnswerSchema>;

export const BookingGuestAnswersSchema = z
  .array(BookingGuestAnswerSchema)
  .max(BOOKING_MAX_GUEST_QUESTIONS)
  .readonly();
export type BookingGuestAnswers = z.infer<typeof BookingGuestAnswersSchema>;

export const CreateBookingReservationInputSchema = z.strictObject({
  slotStart: DateTimeSchema,
  guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  guestEmail: z.string().trim().min(1).max(GUEST_EMAIL_MAX_LENGTH),
  notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).optional(),
  answers: z
    .array(BookingGuestAnswerInputSchema)
    .max(BOOKING_MAX_GUEST_QUESTIONS)
    .optional(),
  guestTimeZone: TimeZoneSchema,
  durationMinutes: BookingDurationMinutesSchema,
  /** Missing ids book type #1; unknown ids are rejected. */
  meetingTypeId: BookingMeetingTypeIdSchema.optional(),
  oneTimeToken: BookingOneTimeTokenSchema.optional(),
});
export type CreateBookingReservationInput = z.infer<
  typeof CreateBookingReservationInputSchema
>;

export const CreateBookingReservationResponseSchema = z.strictObject({
  reservationId: BookingReservationIdSchema,
  slotStart: DateTimeSchema,
  slotEnd: DateTimeSchema,
  guestTimeZone: TimeZoneSchema,
  cancelUrl: z.url(),
  rescheduleUrl: z.url(),
});
export type CreateBookingReservationResponse = z.infer<
  typeof CreateBookingReservationResponseSchema
>;

export const MeetPaymentTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const MeetCheckoutInputSchema =
  CreateBookingReservationInputSchema.extend({
    token: MeetPaymentTokenSchema,
    expectedPrice: MeetPaymentPriceSchema,
  });
export const MeetCheckoutResponseSchema = z.strictObject({
  checkoutUrl: z.url(),
});
export const MeetCheckoutStatusSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("pending") }),
  z.strictObject({ state: z.literal("expired") }),
  z.strictObject({ state: z.literal("refunding") }),
  z.strictObject({ state: z.literal("refunded") }),
  z.strictObject({ state: z.literal("refund_failed") }),
  z.strictObject({
    state: z.literal("booked"),
    reservation: CreateBookingReservationResponseSchema,
  }),
]);
export const MeetHostPaymentsStatusSchema = z.enum([
  "unavailable",
  "not_connected",
  "setup_required",
  "ready",
]);
export const MeetHostOnboardingResponseSchema = z.strictObject({
  url: z.url(),
});

export const PublicGetBookingReservationResponseSchema = z.strictObject({
  slotStart: DateTimeSchema,
  guestTimeZone: TimeZoneSchema,
  durationMinutes: BookingDurationMinutesSchema,
  meetingTypeLabel: z.string().trim().min(1).max(256).optional(),
  hostDisplayName: z.string().trim().min(1).max(256),
  status: BookingReservationStatusSchema,
  bookingSlug: BookingSlugSchema.optional(),
  guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).nullable(),
  /** The page's current question; labels `notes` when present. */
  guestQuestion: BookingGuestQuestionSchema.default(null),
  meetingLocation: BookingMeetingLocationSchema.default(null),
  afterBookingUrl: BookingAfterBookingUrlSchema.default(null),
  createsGoogleMeet: z.boolean().default(true),
  conference: BookingConferenceSchema.optional(),
  /**
   * The event's video link once the provider has created it (Google adds
   * Meet a few seconds after insert). Null until then, or with no video.
   */
  meetLink: z.url().nullable().default(null),
  branding: BookingBrandingSchema.optional(),
  /** False when a paying host removed the Compass Meetings line for guests. */
  showAttribution: z.boolean().default(true),
});
export type PublicGetBookingReservationResponse = z.infer<
  typeof PublicGetBookingReservationResponseSchema
>;

export const PatchBookingReservationInputSchema = z
  .strictObject({
    token: z.string().trim().min(1).max(256),
    name: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH).optional(),
    notes: z.string().trim().max(GUEST_NOTES_MAX_LENGTH).optional(),
  })
  .refine((input) => input.name !== undefined || input.notes !== undefined, {
    message: "Provide name or notes",
  });
export type PatchBookingReservationInput = z.infer<
  typeof PatchBookingReservationInputSchema
>;

export const BOOKING_CANCEL_REASON_MAX_LENGTH = 500;

export const CancelBookingReservationInputSchema = z.strictObject({
  token: z.string().trim().min(1).max(256),
  reason: z.string().trim().max(BOOKING_CANCEL_REASON_MAX_LENGTH).optional(),
});
export type CancelBookingReservationInput = z.infer<
  typeof CancelBookingReservationInputSchema
>;

/** Authenticated host-only rows for the signed-in meet page owner inbox. */
export const HostUpcomingBookingReservationSchema = z.strictObject({
  reservationId: BookingReservationIdSchema,
  guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  guestEmail: z.string().trim().min(1).max(GUEST_EMAIL_MAX_LENGTH),
  slotStart: DateTimeSchema,
  slotEnd: DateTimeSchema,
  durationMinutes: BookingDurationMinutesSchema,
  meetingTypeLabel: z.string().trim().min(1).max(256).optional(),
  answers: BookingGuestAnswersSchema.default([]),
  meetLink: z.url().nullable(),
});
export type HostUpcomingBookingReservation = z.infer<
  typeof HostUpcomingBookingReservationSchema
>;

export const HostUpcomingBookingReservationsResponseSchema = z.strictObject({
  reservations: z.array(HostUpcomingBookingReservationSchema).readonly(),
});
export type HostUpcomingBookingReservationsResponse = z.infer<
  typeof HostUpcomingBookingReservationsResponseSchema
>;

export const BookingReservationSlotsQuerySchema = z.strictObject({
  token: z.string().trim().min(1).max(256),
  start: DateTimeSchema,
  end: DateTimeSchema,
  timeZone: TimeZoneSchema,
});
export type BookingReservationSlotsQuery = z.infer<
  typeof BookingReservationSlotsQuerySchema
>;

export const RescheduleBookingReservationInputSchema = z.strictObject({
  token: z.string().trim().min(1).max(256),
  slotStart: DateTimeSchema,
  guestTimeZone: TimeZoneSchema,
  durationMinutes: BookingDurationMinutesSchema,
});
export type RescheduleBookingReservationInput = z.infer<
  typeof RescheduleBookingReservationInputSchema
>;

export const RescheduleBookingReservationResponseSchema = z.strictObject({
  reservationId: BookingReservationIdSchema,
  slotStart: DateTimeSchema,
  slotEnd: DateTimeSchema,
  guestTimeZone: TimeZoneSchema,
  durationMinutes: BookingDurationMinutesSchema,
  hostDisplayName: z.string().trim().min(1).max(256),
  status: BookingReservationStatusSchema,
  bookingSlug: BookingSlugSchema,
});
export type RescheduleBookingReservationResponse = z.infer<
  typeof RescheduleBookingReservationResponseSchema
>;

export const AdminGetBookingPageResponseSchema = BookingPageSchema.extend({
  hideInviteAttribution: z.boolean().optional(),
  bookingUrl: z.url(),
});
export type AdminGetBookingPageResponse = z.infer<
  typeof AdminGetBookingPageResponseSchema
>;

const stripRemovedBookingPagePutKeys = (value: unknown): unknown => {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const {
    bufferMinutes: _bufferMinutes,
    maxBookingsPerDay: _maxBookingsPerDay,
    welcomeText: _welcomeText,
    guestsCanInviteOthers: _guestsCanInviteOthers,
    ...rest
  } = value as Record<string, unknown>;
  return rest;
};

const AdminPutBookingPageInputObjectSchema = z.strictObject({
  slug: BookingSlugSchema.optional(),
  enabled: z.boolean(),
  durationMinutes: BookingDurationMinutesSchema,
  /**
   * Omitted by clients that predate meeting types; the server then keeps the
   * stored types and moves type #1 to `durationMinutes`.
   */
  meetingTypes: BookingMeetingTypesSchema.optional(),
  destinationCalendarId: CalendarIdSchema,
  blockingCalendarIds: z.array(CalendarIdSchema).min(1).readonly(),
  timeZone: TimeZoneSchema,
  weeklyAvailability: WeeklyAvailabilitySchema,
  minNoticeHours: z
    .number()
    .int()
    .nonnegative()
    .max(BOOKING_MAX_MIN_NOTICE_HOURS)
    .default(4),
  maxHorizonDays: z
    .number()
    .int()
    .positive()
    .max(BOOKING_MAX_HORIZON_DAYS)
    .default(BOOKING_MAX_HORIZON_DAYS),
  meetingBufferMinutes: BookingBufferMinutesSchema.default(0),
  dailyBookingLimit: BookingDailyLimitSchema.default(null),
  timeOff: BookingTimeOffSchema.default([]),
  guestQuestion: BookingGuestQuestionSchema.default(null),
  meetingLocation: BookingMeetingLocationSchema.default(null),
  afterBookingUrl: BookingAfterBookingUrlSchema.default(null),
  /** Email guests a reminder the day before and a thank-you after. */
  guestEmails: z.boolean().default(false),
  hideInviteAttribution: z.boolean().optional(),
});

export const AdminPutBookingPageInputSchema = z.preprocess(
  stripRemovedBookingPagePutKeys,
  AdminPutBookingPageInputObjectSchema,
);
export type AdminPutBookingPageInput = z.infer<
  typeof AdminPutBookingPageInputSchema
>;

/**
 * The PUT body, and only the PUT body. GET responses carry extra keys
 * (`id`, `slug`, `bookingUrl`, …) that `AdminPutBookingPageInputSchema`
 * rejects as a `strictObject`. One picker keeps web form state and the
 * backend record mapper on the same field list.
 */
export function pickAdminPutBookingPageInput(source: {
  slug?: AdminPutBookingPageInput["slug"];
  enabled: AdminPutBookingPageInput["enabled"];
  durationMinutes: AdminPutBookingPageInput["durationMinutes"];
  meetingTypes?: AdminPutBookingPageInput["meetingTypes"] | undefined;
  destinationCalendarId: AdminPutBookingPageInput["destinationCalendarId"];
  blockingCalendarIds: AdminPutBookingPageInput["blockingCalendarIds"];
  timeZone: AdminPutBookingPageInput["timeZone"];
  weeklyAvailability: AdminPutBookingPageInput["weeklyAvailability"];
  minNoticeHours: AdminPutBookingPageInput["minNoticeHours"];
  maxHorizonDays: AdminPutBookingPageInput["maxHorizonDays"];
  meetingBufferMinutes?: AdminPutBookingPageInput["meetingBufferMinutes"];
  dailyBookingLimit?: AdminPutBookingPageInput["dailyBookingLimit"];
  timeOff?: AdminPutBookingPageInput["timeOff"];
  guestQuestion?: AdminPutBookingPageInput["guestQuestion"];
  meetingLocation?: AdminPutBookingPageInput["meetingLocation"];
  afterBookingUrl?: AdminPutBookingPageInput["afterBookingUrl"];
  guestEmails?: AdminPutBookingPageInput["guestEmails"];
  hideInviteAttribution?: boolean;
}): AdminPutBookingPageInput {
  return {
    ...(source.slug !== undefined ? { slug: source.slug } : {}),
    enabled: source.enabled,
    durationMinutes: source.durationMinutes,
    ...(source.meetingTypes !== undefined
      ? { meetingTypes: source.meetingTypes }
      : {}),
    destinationCalendarId: source.destinationCalendarId,
    blockingCalendarIds: source.blockingCalendarIds,
    timeZone: source.timeZone,
    weeklyAvailability: source.weeklyAvailability,
    minNoticeHours: source.minNoticeHours,
    maxHorizonDays: source.maxHorizonDays,
    meetingBufferMinutes: source.meetingBufferMinutes ?? 0,
    dailyBookingLimit: source.dailyBookingLimit ?? null,
    timeOff: source.timeOff ?? [],
    guestQuestion: source.guestQuestion ?? null,
    meetingLocation: source.meetingLocation ?? null,
    afterBookingUrl: source.afterBookingUrl ?? null,
    guestEmails: source.guestEmails ?? false,
    ...(source.hideInviteAttribution !== undefined
      ? { hideInviteAttribution: source.hideInviteAttribution }
      : {}),
  };
}

/** Sentinel destination until the host picks a writable calendar. */
export const BOOKING_PLACEHOLDER_CALENDAR_ID = CalendarIdSchema.parse(
  "000000000000000000000001",
);

/** The form and GET-setup seed share this unconfigured page. */
export function buildDefaultAdminPutInput(
  timeZone: TimeZone,
): AdminPutBookingPageInput {
  return {
    enabled: false,
    durationMinutes: 30,
    destinationCalendarId: BOOKING_PLACEHOLDER_CALENDAR_ID,
    blockingCalendarIds: [BOOKING_PLACEHOLDER_CALENDAR_ID],
    timeZone,
    weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
    minNoticeHours: 4,
    maxHorizonDays: BOOKING_MAX_HORIZON_DAYS,
    meetingBufferMinutes: 0,
    dailyBookingLimit: null,
    timeOff: [],
    guestQuestion: null,
    meetingLocation: null,
    afterBookingUrl: null,
    guestEmails: false,
  };
}

/**
 * GET response for a page with no public link yet: either never saved, or
 * saved but not currently live. `isConfigured` tells those two apart, which
 * the wire otherwise could not - both came back as a bare input object. A
 * draft may already have a chosen address; that value is `suggestedSlug`,
 * not `slug`. The client needs the distinction to know whether it may seed
 * the timezone from the calendar view: an unconfigured GET already returns
 * the host calendar timezone, and the client must not overwrite a stored
 * choice (including UTC) once isConfigured is true.
 */
export const AdminGetBookingPageSetupResponseSchema =
  AdminPutBookingPageInputObjectSchema.omit({ slug: true }).extend({
    isConfigured: z.boolean(),
    suggestedSlug: BookingSlugSchema,
  });
export type AdminGetBookingPageSetupResponse = z.infer<
  typeof AdminGetBookingPageSetupResponseSchema
>;

/** Everything `GET /booking/page` can answer with. */
export type AdminGetBookingPageResult =
  | AdminGetBookingPageResponse
  | AdminGetBookingPageSetupResponse;

/**
 * `bookingUrl` is the discriminator between the two admin answers: only a
 * saved, addressable page carries a public link. One predicate keeps the API
 * parser and every UI consumer narrowing the union the same way. It accepts
 * `unknown` so the response parser can use it before validation.
 */
export const isSavedBookingPage = (
  page: unknown,
): page is AdminGetBookingPageResponse =>
  typeof page === "object" && page !== null && "bookingUrl" in page;

const slugifyBookingCandidate = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Fresh word pairs to try before a taken fun name gets a number. */
const NAUTICAL_SLUG_RETRIES = 8;

/**
 * A host's default meeting address: their name, else their email's
 * local-part, else a fun nautical name like `wandering-ahab` picked from
 * the user id. Never returns a reserved or taken slug.
 */
export const allocateBookingSlug = (
  name: string,
  emailLocalPart: string,
  userIdSuffix: string,
  taken: ReadonlySet<string>,
): string => {
  const isUnavailable = (slug: string): boolean =>
    BOOKING_RESERVED_SLUGS.includes(slug as BookingReservedSlug) ||
    taken.has(slug);

  let candidate = slugifyBookingCandidate(name);

  if (candidate.length < 3) {
    candidate = slugifyBookingCandidate(emailLocalPart);
  }

  if (candidate.length < 3) {
    candidate = nauticalSlugFromSeed(userIdSuffix);
    for (
      let retry = 1;
      retry <= NAUTICAL_SLUG_RETRIES && isUnavailable(candidate);
      retry += 1
    ) {
      candidate = nauticalSlugFromSeed(`${userIdSuffix}:${retry}`);
    }
  }

  candidate = candidate.slice(0, 32);

  if (!isUnavailable(candidate)) {
    return candidate;
  }

  const separator = candidate.includes("-") ? "-" : "";
  for (let suffix = 2; ; suffix += 1) {
    const suffixText = `${separator}${suffix}`;
    const baseMaxLength = Math.max(0, 32 - suffixText.length);
    const nextCandidate = `${candidate.slice(0, baseMaxLength)}${suffixText}`;
    if (!isUnavailable(nextCandidate)) {
      return nextCandidate;
    }
  }
};

export const BookingGuestActionKindSchema = z.enum([
  "booked",
  "cancelled",
  "rescheduled",
]);
export type BookingGuestActionKind = z.infer<
  typeof BookingGuestActionKindSchema
>;

export const BookingNewMeetingsClaimReservationSchema = z.strictObject({
  id: BookingReservationIdSchema,
  guestName: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  slotStart: DateTimeSchema,
  slotEnd: DateTimeSchema,
  kind: BookingGuestActionKindSchema,
  previousSlotStart: DateTimeSchema.optional(),
});
export type BookingNewMeetingsClaimReservation = z.infer<
  typeof BookingNewMeetingsClaimReservationSchema
>;

export const BookingNewMeetingsClaimResponseSchema = z.strictObject({
  count: z.number().int().nonnegative(),
  latest: BookingNewMeetingsClaimReservationSchema.nullable(),
});
export type BookingNewMeetingsClaimResponse = z.infer<
  typeof BookingNewMeetingsClaimResponseSchema
>;

export const BookingGuestRsvpClaimReplySchema = z.strictObject({
  id: ObjectIdStringSchema,
  guestName: z.string().trim().min(1).max(256),
  status: AttendeeResponseStatusSchema,
  slotStart: DateTimeSchema,
  firstObservedAt: DateTimeSchema,
});
export type BookingGuestRsvpClaimReply = z.infer<
  typeof BookingGuestRsvpClaimReplySchema
>;

export const BookingGuestRsvpClaimResponseSchema = z.strictObject({
  count: z.number().int().nonnegative(),
  latest: BookingGuestRsvpClaimReplySchema.nullable(),
  whileYouWereAway: z.boolean(),
});
export type BookingGuestRsvpClaimResponse = z.infer<
  typeof BookingGuestRsvpClaimResponseSchema
>;
