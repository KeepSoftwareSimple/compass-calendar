import { type ObjectId } from "mongodb";
import {
  type ComputeBookingSlotsInput,
  computeBookingSlots,
} from "@core/booking/compute-booking-slots";
import { resolveGuestAnswers } from "@core/booking/guest-answers";
import { occupiesBookingSlot } from "@core/booking/occupies-booking-slot";
import { BaseError } from "@core/errors/errors.base";
import { Logger } from "@core/logger/winston.logger";
import {
  BookingDurationMinutesSchema,
  type BookingGuestAnswers,
  BookingOneTimeTokenSchema,
  type BookingPageStatusResponse,
  BookingPageStatusResponseSchema,
  BookingReservationSlotsQuerySchema,
  BookingSlotsQuerySchema,
  type BookingSlotsResponse,
  BookingSlotsResponseSchema,
  CancelBookingReservationInputSchema,
  CreateBookingReservationInputSchema,
  CreateBookingReservationResponseSchema,
  findPublicMeetingType,
  type HostUpcomingBookingReservationsResponse,
  HostUpcomingBookingReservationsResponseSchema,
  isGuestEmail,
  MeetCheckoutInputSchema,
  type MeetCheckoutStatusSchema,
  MeetPaymentTokenSchema,
  PatchBookingReservationInputSchema,
  type PublicBookingPage,
  PublicBookingPageSchema,
  type PublicGetBookingReservationResponse,
  PublicGetBookingReservationResponseSchema,
  RescheduleBookingReservationInputSchema,
  RescheduleBookingReservationResponseSchema,
  resolveBookingMeetingTypes,
  toPublicBookingPage,
} from "@core/types/booking.contracts";
import { createsGoogleMeetFromConference } from "@core/types/calendar.contracts";
import {
  DateTimeSchema,
  type EventId,
  EventIdSchema,
} from "@core/types/domain-primitives";
import {
  BUSY_QUERY_MAX_WINDOW_MS,
  type BusyAvailabilityResponse,
} from "@core/types/sync/availability.contracts";
import dayjs from "@core/util/date/dayjs";
import { escapeHtml } from "@core/util/escape-html.util";
import { isDuplicateKeyError } from "@core/util/mongo-duplicate-key.util";
import { logMongoNetworkError } from "@core/util/mongo-network-error.util";
import { BookingException, bookingError } from "@backend/booking/booking.error";
import {
  generateCancelToken,
  guestActionTokenAuthorizes,
  guestReadTokenAuthorizes,
  hashCancelToken,
} from "@backend/booking/booking-cancel-token";
import {
  startBookingLifecycleHeartbeat,
  stopBookingLifecycleHeartbeat,
} from "@backend/booking/booking-lifecycle.heartbeat";
import {
  BOOKING_OPERATION_CLAIM_LEASE_MS,
  BOOKING_OPERATION_MAX_ATTEMPTS,
  BOOKING_OPERATION_RETRY_BATCH_SIZE,
  BOOKING_OPERATION_RETRY_INTERVAL_MS,
  bookingOperationBackoffMs,
} from "@backend/booking/booking-operation.constants";
import {
  type BookingOperationRecord,
  type CancelBookingOperationRecord,
  type CreateBookingOperationRecord,
  type EditBookingOperationRecord,
  type RescheduleBookingOperationRecord,
} from "@backend/booking/booking-operation.record";
import { bookingOperationRepository } from "@backend/booking/booking-operation.repository";
import { shouldYieldOverlap } from "@backend/booking/booking-overlap";
import { guestActionUrls } from "@backend/booking/booking-page.mapper";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import {
  bookingReservationRepository,
  confirmedReservationScanRange,
} from "@backend/booking/booking-reservation.repository";
import { reconcileBookingPageBlockingCalendars } from "@backend/booking/services/booking-blocking-calendars";
import { publicBookingBranding } from "@backend/booking/services/booking-branding.service";
import {
  destinationReadinessReason,
  loadDestinationCatalog,
} from "@backend/booking/services/booking-destination-readiness";
import {
  BOOKING_ATTRIBUTION_URL,
  resolveBookingInviteAttribution,
} from "@backend/booking/services/booking-invite-attribution";
import {
  accessAllowsPaidBookings,
  emptyBookableStatus,
  hostAllowsGuestWrites,
  mapProbeToStatus,
  meetingTypesForMeetAccess,
  probeBookability,
  resolveMeetAccess,
} from "@backend/booking/services/booking-readiness";
import { type CalendarBookingPort } from "@backend/booking/services/calendar-booking.port";
import { CalendarBookingService } from "@backend/booking/services/calendar-booking.service";
import { resolveBookingDestinationConference } from "@backend/booking/services/destination-conference";
import {
  acceptsNewMeetCheckouts,
  meetIsLiveMode,
  meetStripeGateway,
} from "@backend/booking/services/meet-payment.config";
import { MEET_CHECKOUT_HOLD_SECONDS } from "@backend/booking/services/meet-payment.stripe";
import {
  cancelUnpaidMeetCheckout,
  reconcileMeetPayments,
} from "@backend/booking/services/meet-payment-settlement.service";
import { resolveMeetLinksByEventId } from "@backend/booking/services/owner-upcoming-meet-links";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { toSyncPrincipal } from "@backend/common/services/sync-service/sync-principal";
import { enqueueBookingGuestEmails } from "@backend/email/booking-guest-email";
import { enqueueBookingHostEmail } from "@backend/email/booking-host-email.enrollment";
import { EventMutationException } from "@backend/event/event.error";
import { zoomService } from "@backend/zoom/zoom.service";

const logger = Logger("app:booking.public");

const GUEST_PAGE_NOT_ACCEPTING_BOOKINGS =
  "This page is not accepting meetings.";

const assertHostAllowsGuestWrites = async (userId: ObjectId): Promise<void> => {
  if (!(await hostAllowsGuestWrites(userId))) {
    throw bookingError("SLOT_UNAVAILABLE", GUEST_PAGE_NOT_ACCEPTING_BOOKINGS);
  }
};

/**
 * Every guest-facing lookup failure - unknown id, wrong or expired token,
 * cancelled reservation, missing page - answers with the same 404. Minting it
 * in one place keeps the code and the message from drifting apart and
 * accidentally telling a guest which of those it was.
 */
const reservationNotFound = () =>
  bookingError("RESERVATION_NOT_FOUND", "Reservation not found");

const pageNotFound = () =>
  bookingError("PAGE_NOT_FOUND", "Meeting page not found");

const assertPageOwner = async (
  userId: ObjectId,
  slug: string,
): Promise<BookingPageRecord> => {
  const page = await bookingPageRepository.findBySlug(slug);
  if (!page?.userId.equals(userId)) {
    throw pageNotFound();
  }
  return page;
};

const reservationDurationMinutes = (
  reservation: BookingReservationRecord,
): number => {
  const minutes = Math.round(
    (reservation.slotEnd.getTime() - reservation.slotStart.getTime()) / 60_000,
  );
  return BookingDurationMinutesSchema.parse(minutes);
};

const guestTokenFrom = (raw: unknown): string => {
  if (
    raw === null ||
    typeof raw !== "object" ||
    !("token" in raw) ||
    typeof raw.token !== "string" ||
    raw.token.trim() === ""
  ) {
    throw reservationNotFound();
  }
  return raw.token;
};

const isSlotUnavailable = (error: unknown): boolean =>
  error instanceof BookingException && error.bookingCode === "SLOT_UNAVAILABLE";

const reservationConflict = () =>
  bookingError("RESERVATION_CONFLICT", "This meeting was changed. Try again.");

/**
 * Minted in one place for the same reason as {@link reservationNotFound}: a
 * guest who raced someone else, whose slot aged past the notice window, or
 * whose operation was compensated all get one answer, and the wording cannot
 * drift between the ten places that give it.
 */
const slotNoLongerAvailable = () =>
  bookingError("SLOT_UNAVAILABLE", "Selected slot is no longer available");

const reservationClosedForGuestMutation = (
  reservation: BookingReservationRecord,
): boolean =>
  reservation.status === "cancelled" || reservation.status === "cancelling";

const compensationFailureCause = (error: unknown): string => {
  if (error instanceof BaseError) return error.result;
  if (error instanceof Error) return error.message;
  return String(error);
};

const truncatedOperationError = (error: unknown): string =>
  compensationFailureCause(error).slice(0, 500);

/**
 * Hand an operation back to the recovery loop. Every caller wants the same
 * three things - the operation's own backoff, the truncated cause, and no
 * other status change - so the schedule is computed here rather than at each
 * failure site.
 */
const scheduleOperationRetry = async (
  operation: BookingOperationRecord,
  error: unknown,
): Promise<void> => {
  await bookingOperationRepository.scheduleRetry(
    operation._id,
    new Date(Date.now() + bookingOperationBackoffMs(operation.attemptCount)),
    truncatedOperationError(error),
  );
};

/**
 * Statuses a resume can no longer carry forward: the operation is already
 * being undone or was undone. `failed` stays resumable so a guest retry or
 * recovery worker can submit again; overlap scans ignore failed ops.
 */
const operationIsSpent = (operation: BookingOperationRecord): boolean =>
  operation.status === "compensating" || operation.status === "compensated";

/**
 * Advance an operation to `submitted` and keep reading from the stored record,
 * so a concurrent attempt count is not lost. `markStatus` answers with the
 * whole union, so the kind check re-narrows it to the caller's operation type;
 * a missing or reshaped record falls back to the in-memory copy.
 */
const markOperationSubmitted = async <T extends BookingOperationRecord>(
  operation: T,
): Promise<T> => {
  const submitted = await bookingOperationRepository.markStatus(
    operation._id,
    "submitted",
  );
  return submitted?.kind === operation.kind
    ? (submitted as T)
    : { ...operation, status: "submitted" };
};

/**
 * A unique-index collision on an in-flight operation insert means another
 * request claimed this reservation first. What the guest is told depends on
 * what the winner is doing, so re-read it instead of guessing. Returns the
 * error to throw so the decision reads as one statement at the call site.
 */
const inFlightInsertConflict = async (
  reservationId: ObjectId,
  error: unknown,
): Promise<unknown> => {
  if (!isDuplicateKeyError(error)) {
    return error;
  }
  const existing =
    await bookingOperationRepository.findInFlightByReservationId(reservationId);
  return existing?.kind === "cancel"
    ? reservationNotFound()
    : reservationConflict();
};

export const publicBookingCompensationLog = {
  failed(
    error: unknown,
    context: {
      tenantId: string;
      principalId: string;
      calendarId: string;
      eventId: string;
      slotStart: string;
    },
  ): void {
    logger.error(
      `Failed to compensate booking calendar event ${context.eventId}: ${compensationFailureCause(error)}`,
      context,
    );
  },
};

export const publicBookingSlotsLog = {
  unbookable(meta: {
    slug: string;
    userId: string;
    complete: boolean;
    issueReasons: string[];
    issueCalendarIds: string[];
    connectionStates: string[];
    destinationReason: string | null;
  }): void {
    logger.warn("Public booking slots unbookable", meta);
  },
};

const assertGuestEmail = (email: string): void => {
  if (!isGuestEmail(email)) {
    throw bookingError("INVALID_INPUT", "Invalid guest email");
  }
};

const ONE_TIME_LINK_USED_MESSAGE =
  "This one-time link was already used. Ask for a new link.";

/**
 * The page a guest may book: a live page, or any saved page opened through
 * one of its unused one-time links. A used link answers ONE_TIME_LINK_USED
 * even on a live page, so the guest learns why it stopped working. Create
 * passes `allowUsedOneTimeLink` so a retried confirm can still find the
 * booking it already made; it checks the link itself after that.
 */
interface OfferedInterval {
  start: Date;
  end: Date;
}

/**
 * A guest's page. `offeredWindows` is set when the one-time link offers only
 * the times its host picked; slots and the booking re-check then use those
 * instead of weekly hours.
 */
type GuestBookingPage = BookingPageRecord & {
  bookingSlug: string;
  offeredWindows?: OfferedInterval[];
};

const resolveGuestPage = async (
  slug: string,
  rawOneTimeToken: unknown,
  options: { allowUsedOneTimeLink?: boolean } = {},
): Promise<GuestBookingPage> => {
  const record = await bookingPageRepository.findBySlug(slug);
  if (!record?.bookingSlug) {
    throw bookingError("PAGE_NOT_FOUND", "Meeting page not found");
  }
  const page = { ...record, bookingSlug: record.bookingSlug };
  const token = BookingOneTimeTokenSchema.optional().safeParse(rawOneTimeToken);
  if (!token.success || token.data === undefined) {
    if (!page.enabled) {
      throw bookingError("PAGE_NOT_FOUND", "Meeting page not found");
    }
    return page;
  }
  const link = findOneTimeLink(page, token.data);
  if (!link) {
    throw bookingError("PAGE_NOT_FOUND", "Meeting page not found");
  }
  if (link.usedAt && !options.allowUsedOneTimeLink) {
    throw bookingError("ONE_TIME_LINK_USED", ONE_TIME_LINK_USED_MESSAGE);
  }
  return link.windows?.length
    ? { ...page, offeredWindows: link.windows }
    : page;
};

const findOneTimeLink = (page: BookingPageRecord, token: string) => {
  const tokenHash = hashCancelToken(token);
  return page.oneTimeLinks?.find((link) => link.tokenHash === tokenHash);
};

const getHostDisplayName = async (userId: ObjectId): Promise<string> => {
  const user = await mongoService.user.findOne(
    { _id: userId },
    { projection: { name: 1 } },
  );
  const name = user?.name?.trim();
  if (!name) {
    throw bookingError("PAGE_NOT_FOUND", "Meeting page not found");
  }
  return name;
};

const parseSlotsQuery = (rawQuery: unknown) => {
  const query = BookingSlotsQuerySchema.parse(rawQuery);
  const startMs = Date.parse(query.start);
  const endMs = Date.parse(query.end);
  if (endMs <= startMs) {
    throw bookingError("INVALID_INPUT", "end must be after start");
  }
  if (endMs - startMs > BUSY_QUERY_MAX_WINDOW_MS) {
    throw bookingError("INVALID_INPUT", "window must not exceed 60 days");
  }
  return query;
};

const slotEndForStart = (slotStart: Date, durationMinutes: number): Date =>
  new Date(slotStart.getTime() + durationMinutes * 60_000);

const assertPinnedDuration = (
  requestedMinutes: number,
  pageDurationMinutes: number,
): void => {
  if (requestedMinutes !== pageDurationMinutes) {
    throw slotNoLongerAvailable();
  }
};

/**
 * HTML, the same format the web description editor saves, so the guest links
 * render as short "Cancel | Reschedule" anchors instead of raw token URLs.
 * Guest notes are escaped: they are untrusted input landing in the host's
 * calendar.
 */
const bookingEventDescription = (
  notes: string | null | undefined,
  cancelUrl: string,
  rescheduleUrl: string,
  showAttribution: boolean,
  answers: BookingGuestAnswers = [],
  zoomJoinUrl?: string | null,
): string => {
  const zoom = zoomJoinUrl
    ? `Join Zoom meeting: <a href="${escapeHtml(zoomJoinUrl)}">${escapeHtml(zoomJoinUrl)}</a><br><br>`
    : "";
  const links = `${zoom}<a href="${escapeHtml(cancelUrl)}">Cancel</a> | <a href="${escapeHtml(rescheduleUrl)}">Reschedule</a>`;
  const answerBlocks = answers.map(
    ({ question, answer }) =>
      `<b>${escapeHtml(question)}</b><br>${escapeHtml(answer).replace(/\n/g, "<br>")}<br><br>`,
  );
  const trimmed = notes?.trim();
  const heading = `${answerBlocks.join("")}${
    trimmed ? `${escapeHtml(trimmed).replace(/\n/g, "<br>")}<br><br>` : ""
  }`;
  const attribution = showAttribution
    ? `<br><br>Booked with Compass Meetings. <a href="${escapeHtml(BOOKING_ATTRIBUTION_URL)}">Make your own free booking page</a>`
    : "";
  return `${heading}${links}${attribution}`;
};

/**
 * The meeting type fields to copy forward, omitted rather than undefined so
 * Mongo never stores a null the strict record schema would reject.
 */
const meetingTypeSnapshot = (source: {
  meetingTypeId?: string;
  meetingTypeLabel?: string;
}): { meetingTypeId?: string; meetingTypeLabel?: string } => ({
  ...(source.meetingTypeId ? { meetingTypeId: source.meetingTypeId } : {}),
  ...(source.meetingTypeLabel
    ? { meetingTypeLabel: source.meetingTypeLabel }
    : {}),
});

/** Omitted when empty, so old and answer-less bookings look the same. */
const answersSnapshot = (
  answers: BookingGuestAnswers,
): { answers?: BookingGuestAnswers } => (answers.length > 0 ? { answers } : {});

const meetingTypeLabelFor = (reservation: BookingReservationRecord) =>
  reservation.meetingTypeLabel
    ? { meetingTypeLabel: reservation.meetingTypeLabel }
    : {};

/**
 * The event's location: the host's address or phone when set, otherwise the
 * booking's Zoom link so every calendar app shows it.
 */
const bookingEventLocation = (
  page: BookingPageRecord,
  zoomJoinUrl: string | null | undefined,
): string | null => page.meetingLocation ?? zoomJoinUrl ?? null;

const zoomMeetingSnapshot = (source: {
  zoomMeetingId?: string;
  zoomJoinUrl?: string;
}): { zoomMeetingId?: string; zoomJoinUrl?: string } =>
  source.zoomMeetingId && source.zoomJoinUrl
    ? { zoomMeetingId: source.zoomMeetingId, zoomJoinUrl: source.zoomJoinUrl }
    : {};

const minutesBetween = (start: Date, end: Date) =>
  Math.round((end.getTime() - start.getTime()) / 60_000);

const logZoomFailure = (message: string, error: unknown) => {
  logger.warn(message, {
    message: error instanceof Error ? error.message : String(error),
  });
};

/** Best effort: the calendar event is the source of truth for the time. */
const moveZoomMeeting = async (
  page: BookingPageRecord,
  reservation: BookingReservationRecord,
): Promise<void> => {
  if (!reservation.zoomMeetingId) {
    return;
  }
  try {
    await zoomService.updateMeeting(page.userId, reservation.zoomMeetingId, {
      start: reservation.slotStart,
      durationMinutes: minutesBetween(
        reservation.slotStart,
        reservation.slotEnd,
      ),
      timeZone: page.timeZone,
    });
  } catch (error) {
    logZoomFailure("Could not move the Zoom meeting for a booking", error);
  }
};

/** Best effort: a leftover Zoom meeting is harmless once the event is gone. */
const deleteZoomMeeting = async (
  userId: ObjectId,
  zoomMeetingId: string | undefined,
): Promise<void> => {
  if (!zoomMeetingId) {
    return;
  }
  try {
    await zoomService.deleteMeeting(userId, zoomMeetingId);
  } catch (error) {
    logZoomFailure("Could not delete the Zoom meeting for a booking", error);
  }
};

const durationMinutesForReservation = (
  reservation: BookingReservationRecord,
  pageDurationMinutes: number,
) => {
  const fromSlot = Math.round(
    (reservation.slotEnd.getTime() - reservation.slotStart.getTime()) / 60_000,
  );
  return BookingDurationMinutesSchema.safeParse(fromSlot).success
    ? fromSlot
    : pageDurationMinutes;
};

/**
 * Load a reservation the guest's token actually authorizes, or 404.
 *
 * The cancel and patch entrypoints both stand on exactly this check, so it
 * lives here once: a token that no longer authorizes must never reach the
 * calendar calls below it.
 */
const loadGuestAuthorizedReservation = async (
  reservationId: ObjectId,
  token: string,
): Promise<BookingReservationRecord> => {
  const reservation =
    await bookingReservationRepository.findById(reservationId);
  if (
    !reservation ||
    !guestActionTokenAuthorizes(
      reservation.cancelTokenHash,
      token,
      reservation.slotEnd,
    )
  ) {
    throw reservationNotFound();
  }
  return reservation;
};

const loadGuestReadAuthorizedReservation = async (
  reservationId: ObjectId,
  token: string,
): Promise<BookingReservationRecord> => {
  const reservation =
    await bookingReservationRepository.findById(reservationId);
  if (
    !reservation ||
    !guestReadTokenAuthorizes(reservation.cancelTokenHash, token)
  ) {
    throw reservationNotFound();
  }
  return reservation;
};

const resolveReservationPage = async (
  reservation: BookingReservationRecord,
): Promise<BookingPageRecord> => {
  const page = await bookingPageRepository.findById(reservation.pageId);
  if (!page) {
    throw reservationNotFound();
  }
  return page;
};

/** As above, but for the reads that have to hand the guest back a slug. */
const resolveReservationPublicPage = async (
  reservation: BookingReservationRecord,
): Promise<BookingPageRecord & { bookingSlug: string }> => {
  const page = await resolveReservationPage(reservation);
  if (!page.bookingSlug) {
    throw reservationNotFound();
  }
  return { ...page, bookingSlug: page.bookingSlug };
};

const notifyByEmail = async (
  page: BookingPageRecord,
  reservationId: ObjectId,
): Promise<void> => {
  const reservation =
    await bookingReservationRepository.findById(reservationId);
  if (!reservation) {
    return;
  }
  await enqueueBookingHostEmail(page, reservation);
  await enqueueBookingGuestEmails(page, reservation);
};

const presentReservation = async (
  reservation: BookingReservationRecord,
  page: BookingPageRecord & { bookingSlug: string },
  hostDisplayName: string,
): Promise<PublicGetBookingReservationResponse> => {
  const conference = reservation.zoomJoinUrl
    ? "zoom"
    : await resolveBookingDestinationConference(page);
  return PublicGetBookingReservationResponseSchema.parse({
    slotStart: reservation.slotStart.toISOString(),
    guestTimeZone: reservation.guestTimeZone,
    durationMinutes: durationMinutesForReservation(
      reservation,
      page.durationMinutes,
    ),
    ...meetingTypeLabelFor(reservation),
    hostDisplayName,
    status: reservation.status,
    bookingSlug: page.bookingSlug,
    guestName: reservation.guestName,
    notes: reservation.notes,
    guestQuestion: page.guestQuestion ?? null,
    meetingLocation: page.meetingLocation ?? null,
    afterBookingUrl: page.afterBookingUrl ?? null,
    createsGoogleMeet: createsGoogleMeetFromConference(conference),
    conference,
    meetLink:
      reservation.status === "confirmed" && conference !== "none"
        ? await meetLinkForReservation(page, reservation)
        : null,
    ...publicBookingBranding(page),
    showAttribution: await resolveBookingInviteAttribution(page),
  });
};

/**
 * The confirmation page's video link. Best effort: a Sync hiccup leaves the
 * link out (the invite email still has it) instead of failing the page.
 */
const meetLinkForReservation = async (
  page: BookingPageRecord,
  reservation: BookingReservationRecord,
): Promise<string | null> => {
  if (!reservation.calendarEventId) {
    return null;
  }
  try {
    const links = await resolveMeetLinksByEventId(
      page.userId,
      page.destinationCalendarId,
      [reservation],
    );
    return links.get(reservation.calendarEventId) ?? null;
  } catch (error) {
    logger.warn("Could not load the meeting link for a confirmation", {
      reservationId: reservation._id.toHexString(),
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
};

/**
 * The reschedule answer, built the same way whether the guest is waiting on
 * the request or the recovery loop finished the operation later.
 */
const presentRescheduled = (
  reservation: BookingReservationRecord,
  page: BookingPageRecord,
  hostDisplayName: string,
) =>
  RescheduleBookingReservationResponseSchema.parse({
    reservationId: reservation._id.toString(),
    slotStart: reservation.slotStart.toISOString(),
    slotEnd: reservation.slotEnd.toISOString(),
    guestTimeZone: reservation.guestTimeZone,
    durationMinutes: durationMinutesForReservation(
      reservation,
      page.durationMinutes,
    ),
    hostDisplayName,
    status: reservation.status,
    bookingSlug: page.bookingSlug ?? "",
  });

const nextGuestNotes = (
  incoming: string | undefined,
  current: string | null,
): string | null => {
  if (incoming === undefined) {
    return current;
  }
  return incoming.length > 0 ? incoming : null;
};

/**
 * The confirmed reservations the slot engine must treat as taken, minus the
 * guest's own reservation when it is the one being moved. Each keeps its own
 * length, so a 60 minute booking blocks a full hour on a page whose first
 * meeting type is 30 minutes.
 *
 * `computeSlotsForPage` and `assertSlotAvailable` must agree exactly on this
 * set for the same reason they share {@link slotEngineInputForPage}: a slot
 * the guest was offered must not be rejected (or accepted) differently by the
 * re-check.
 */
const confirmedIntervalsForWindow = async (
  page: BookingPageRecord,
  windowStart: Date,
  windowEnd: Date,
  omitReservationStart: Date | undefined,
): Promise<{ start: Date; end: Date }[]> => {
  const omitStartMs = omitReservationStart?.getTime();
  const [confirmed, holds] = await Promise.all([
    bookingReservationRepository.listConfirmedIntervalsByPageId(
      page._id,
      confirmedReservationScanRange(windowStart, windowEnd),
    ),
    bookingOperationRepository.listPaymentHolds(
      page._id,
      windowStart,
      windowEnd,
    ),
  ]);
  const intervals = [...confirmed, ...holds];
  return intervals
    .filter((interval) => interval.slotStart.getTime() !== omitStartMs)
    .map((interval) => ({ start: interval.slotStart, end: interval.slotEnd }));
};

/**
 * The in-flight operation a guest mutation has to live with, or the error it
 * loses to. A cancel in flight means the reservation is gone as far as the
 * guest is concerned; the other kind of mutation in flight is a conflict.
 * Patch and reschedule triage this identically apart from which kind blocks
 * them, so the two answers are minted here rather than at both entrypoints.
 */
const inFlightForGuestMutation = async (
  reservationId: ObjectId,
  conflictingKind: "edit" | "reschedule",
): Promise<BookingOperationRecord | null> => {
  const inFlight =
    await bookingOperationRepository.findInFlightByReservationId(reservationId);
  if (inFlight?.kind === "cancel") {
    throw reservationNotFound();
  }
  if (inFlight?.kind === conflictingKind) {
    throw reservationConflict();
  }
  return inFlight;
};

/**
 * How far around a slot window the engine needs facts. Busy time is read a
 * buffer wider on each side, and bookings cover the whole host-local days
 * the window touches so the daily limit counts every booking on them. The
 * busy read stays within Sync's 60-day bound.
 */
const slotContextWindows = (
  page: BookingPageRecord,
  windowStart: Date,
  windowEnd: Date,
) => {
  const bufferMs = (page.meetingBufferMinutes ?? 0) * 60_000;
  const busyStart = new Date(windowStart.getTime() - bufferMs);
  const busyEnd = new Date(
    Math.min(
      windowEnd.getTime() + bufferMs,
      busyStart.getTime() + BUSY_QUERY_MAX_WINDOW_MS,
    ),
  );
  const bookingsStart = new Date(
    Math.min(
      busyStart.getTime(),
      dayjs(windowStart).tz(page.timeZone).startOf("day").valueOf(),
    ),
  );
  const bookingsEnd = new Date(
    Math.max(
      windowEnd.getTime() + bufferMs,
      dayjs(windowEnd).tz(page.timeZone).endOf("day").valueOf(),
    ),
  );
  return {
    busy: { start: busyStart, end: busyEnd },
    bookings: { start: bookingsStart, end: bookingsEnd },
  };
};

/**
 * Every page-derived knob the slot engine reads, in one place.
 *
 * `getSlots` and `createReservation` must agree exactly on what the engine is
 * told, or a slot the guest was offered could be rejected (or, worse, accepted)
 * by the re-check. Building both inputs here removes the chance of the two
 * field literals drifting apart.
 */
const slotEngineInputForPage = (
  page: BookingPageRecord & { offeredWindows?: readonly OfferedInterval[] },
  durationMinutes: number,
  availability: BusyAvailabilityResponse,
  confirmedReservations: readonly { start: Date; end: Date }[],
  window: { now: Date; windowStart: Date; windowEnd: Date },
): ComputeBookingSlotsInput => ({
  timeZone: page.timeZone,
  durationMinutes: BookingDurationMinutesSchema.parse(durationMinutes),
  weeklyAvailability: page.weeklyAvailability,
  minNoticeHours: page.minNoticeHours,
  maxHorizonDays: page.maxHorizonDays,
  bufferMinutes: page.meetingBufferMinutes ?? 0,
  dailyBookingLimit: page.dailyBookingLimit ?? null,
  timeOff: page.timeOff ?? [],
  bookings: confirmedReservations,
  busyIntervals: availability.intervals
    .filter((interval) => occupiesBookingSlot(interval))
    .map((interval) => ({
      start: new Date(interval.start),
      end: new Date(interval.end),
    }))
    // Reservations join the busy intervals as real intervals: meeting types
    // can differ in length, so each one must block its own duration.
    .concat(confirmedReservations),
  now: window.now,
  windowStart: window.windowStart,
  windowEnd: window.windowEnd,
  ...(page.offeredWindows ? { offeredWindows: page.offeredWindows } : {}),
});

export class PublicBookingService {
  constructor(
    private readonly calendarBookingPort?: CalendarBookingPort,
    private readonly afterOverlapClaim: () => Promise<void> = async () => {},
  ) {}

  private get calendarBooking(): CalendarBookingPort {
    return this.calendarBookingPort ?? new CalendarBookingService();
  }

  private async losesOverlapClaim(
    pageId: ObjectId,
    slotStart: Date,
    slotEnd: Date,
    selfOperationId: ObjectId,
    selfReservationId: ObjectId,
  ): Promise<boolean> {
    const confirmedReservationIds =
      await bookingReservationRepository.listConfirmedOverlapping(
        pageId,
        slotStart,
        slotEnd,
      );
    const inFlight = await bookingOperationRepository.listInFlightOverlapping(
      pageId,
      slotStart,
      slotEnd,
    );
    return shouldYieldOverlap({
      selfOperationId,
      selfReservationId,
      confirmedReservationIds,
      inFlight,
    });
  }

  async getPublicPage(
    slug: string,
    oneTimeToken?: unknown,
  ): Promise<PublicBookingPage> {
    const page = await resolveGuestPage(slug, oneTimeToken);
    // Host first: a page whose account is gone is not found, not "not
    // accepting meetings" (a 409 that guests and monitors read as an outage).
    const hostDisplayName = await getHostDisplayName(page.userId);
    const access = await resolveMeetAccess(page.userId);
    if (access === "blocked") {
      throw bookingError("SLOT_UNAVAILABLE", GUEST_PAGE_NOT_ACCEPTING_BOOKINGS);
    }
    const conference = await resolveBookingDestinationConference(page);
    // resolveGuestPage only returns an off page for a valid one-time link,
    // and to that guest the page is open.
    return PublicBookingPageSchema.parse({
      ...toPublicBookingPage(
        {
          ...page,
          enabled: true,
          meetingTypes: meetingTypesForMeetAccess(page, access),
        },
        hostDisplayName,
        conference,
      ),
      ...publicBookingBranding(page),
      showAttribution: await resolveBookingInviteAttribution(page),
      offeredTimes: Boolean(page.offeredWindows),
      ...(!accessAllowsPaidBookings(access) &&
      meetingTypesForMeetAccess(page, access).some((type) => type.paymentPrice)
        ? { paidBookingsPaused: true }
        : {}),
    });
  }

  async getHostPageStatus(
    userId: ObjectId,
  ): Promise<BookingPageStatusResponse> {
    const page = await bookingPageRepository.findByUserId(userId);
    if (!page?.enabled) {
      return emptyBookableStatus();
    }
    const visibleTypes = resolveBookingMeetingTypes(page).filter(
      (type) => !type.hidden,
    );
    if (
      visibleTypes.length > 0 &&
      visibleTypes.every((type) => type.paymentPrice) &&
      !accessAllowsPaidBookings(await resolveMeetAccess(userId))
    ) {
      return BookingPageStatusResponseSchema.parse({
        bookable: false,
        reasons: [{ kind: "billing", reason: "PAID_MEETINGS_PAUSED" }],
      });
    }
    const now = new Date();
    const probe = await probeBookability(
      page,
      {
        start: now,
        end: dayjs(now).add(page.maxHorizonDays, "day").toDate(),
      },
      this.calendarBooking,
    );
    return BookingPageStatusResponseSchema.parse(mapProbeToStatus(probe));
  }

  async listHostUpcomingReservations(
    userId: ObjectId,
    slug: string,
  ): Promise<HostUpcomingBookingReservationsResponse> {
    const page = await assertPageOwner(userId, slug);
    const now = new Date();
    const reservations =
      await bookingReservationRepository.listUpcomingConfirmedByPageId(
        page._id,
        now,
      );
    const meetLinksByEventId = await resolveMeetLinksByEventId(
      page.userId,
      page.destinationCalendarId,
      reservations,
    );
    return HostUpcomingBookingReservationsResponseSchema.parse({
      reservations: reservations.map((reservation) => ({
        reservationId: reservation._id.toHexString(),
        guestName: reservation.guestName,
        guestEmail: reservation.guestEmail,
        slotStart: DateTimeSchema.parse(reservation.slotStart.toISOString()),
        slotEnd: DateTimeSchema.parse(reservation.slotEnd.toISOString()),
        durationMinutes: reservationDurationMinutes(reservation),
        ...meetingTypeLabelFor(reservation),
        answers: reservation.answers ?? [],
        meetLink: reservation.calendarEventId
          ? (meetLinksByEventId.get(reservation.calendarEventId) ?? null)
          : null,
      })),
    });
  }

  async cancelReservationForPageOwner(
    userId: ObjectId,
    slug: string,
    reservationId: ObjectId,
  ): Promise<void> {
    const page = await assertPageOwner(userId, slug);
    const reservation =
      await bookingReservationRepository.findById(reservationId);
    if (
      !reservation?.pageId.equals(page._id) ||
      reservation.status === "cancelled"
    ) {
      throw reservationNotFound();
    }
    await this.finalizeCancel(reservation);
  }

  async getSlots(
    slug: string,
    rawQuery: unknown,
  ): Promise<BookingSlotsResponse> {
    const query = parseSlotsQuery(rawQuery);
    const page = await resolveGuestPage(slug, query.oneTimeToken);
    const access = await resolveMeetAccess(page.userId);
    if (access === "blocked") {
      return BookingSlotsResponseSchema.parse({ slots: [], bookable: false });
    }
    const meetingType = findPublicMeetingType(
      meetingTypesForMeetAccess(page, access),
      query.meetingTypeId,
    );
    if (!meetingType) throw slotNoLongerAvailable();
    if (
      meetingType.paymentPrice &&
      (query.oneTimeToken ||
        !accessAllowsPaidBookings(access) ||
        !page.stripeMerchantId ||
        !acceptsNewMeetCheckouts())
    ) {
      return BookingSlotsResponseSchema.parse({ slots: [], bookable: false });
    }
    const slots = await this.computeSlotsForPage(
      page,
      query,
      meetingType.durationMinutes,
    );
    if (!meetingType.paymentPrice) return slots;
    const cutoff =
      Date.now() +
      (MEET_CHECKOUT_HOLD_SECONDS + 240) * 1000 +
      page.minNoticeHours * 3600000;
    return {
      ...slots,
      slots: slots.slots.filter((slot) => Date.parse(slot.slotStart) >= cutoff),
    };
  }

  async getReservationSlots(
    reservationId: ObjectId,
    rawQuery: unknown,
  ): Promise<BookingSlotsResponse> {
    guestTokenFrom(rawQuery);
    const query = BookingReservationSlotsQuerySchema.parse(rawQuery);
    const reservation = await loadGuestAuthorizedReservation(
      reservationId,
      query.token,
    );
    if (reservationClosedForGuestMutation(reservation)) {
      throw reservationNotFound();
    }
    const page = await resolveReservationPublicPage(reservation);
    const slotsQuery = parseSlotsQuery({
      start: query.start,
      end: query.end,
      timeZone: query.timeZone,
    });
    const response = await this.computeSlotsForPage(
      page,
      slotsQuery,
      durationMinutesForReservation(reservation, page.durationMinutes),
      {
        excludeEventIds: reservation.calendarEventId
          ? [reservation.calendarEventId as EventId]
          : undefined,
        omitReservationStart: reservation.slotStart,
      },
    );
    const currentStartMs = reservation.slotStart.getTime();
    return BookingSlotsResponseSchema.parse({
      ...response,
      slots: response.slots.filter(
        (slot) => Date.parse(slot.slotStart) !== currentStartMs,
      ),
    });
  }

  private async computeSlotsForPage(
    page: BookingPageRecord,
    query: { start: string; end: string },
    durationMinutes: number,
    options: {
      excludeEventIds?: readonly EventId[];
      omitReservationStart?: Date;
    } = {},
  ): Promise<BookingSlotsResponse> {
    const now = new Date();
    const windowStart = new Date(query.start);
    const requestedEnd = new Date(query.end);
    const horizonEnd = dayjs(now).add(page.maxHorizonDays, "day").toDate();
    const windowEnd =
      requestedEnd.getTime() > horizonEnd.getTime() ? horizonEnd : requestedEnd;

    const context = slotContextWindows(page, windowStart, windowEnd);
    const reconciled = await reconcileBookingPageBlockingCalendars(page);
    const probe = await probeBookability(
      reconciled,
      context.busy,
      this.calendarBooking,
      { excludeEventIds: options.excludeEventIds },
    );

    if (!probe.bookable) {
      if (probe.availability) {
        publicBookingSlotsLog.unbookable({
          slug: page.bookingSlug ?? "",
          userId: page.userId.toString(),
          complete: probe.availability.complete,
          issueReasons: probe.availability.issues.map((issue) => issue.reason),
          issueCalendarIds: probe.availability.issues.map(
            (issue) => issue.calendarId,
          ),
          connectionStates: probe.availability.connections.map(
            (connection) => connection.state,
          ),
          destinationReason: probe.destinationReason?.reason ?? null,
        });
      }
      return BookingSlotsResponseSchema.parse({
        slots: [],
        bookable: false,
      });
    }

    const availability = probe.availability;
    if (!availability) {
      return BookingSlotsResponseSchema.parse({
        slots: [],
        bookable: true,
      });
    }

    const confirmed = await confirmedIntervalsForWindow(
      page,
      context.bookings.start,
      context.bookings.end,
      options.omitReservationStart,
    );
    const slotStarts = computeBookingSlots(
      slotEngineInputForPage(page, durationMinutes, availability, confirmed, {
        now,
        windowStart,
        windowEnd,
      }),
    );

    return BookingSlotsResponseSchema.parse({
      bookable: true,
      slots: slotStarts.map((slotStart) => ({
        slotStart,
        slotEnd: slotEndForStart(
          new Date(slotStart),
          durationMinutes,
        ).toISOString(),
      })),
    });
  }

  private async assertSlotAvailable(
    page: BookingPageRecord & { offeredWindows?: readonly OfferedInterval[] },
    slotStart: Date,
    slotEnd: Date,
    options: {
      excludeEventIds?: readonly EventId[];
      omitReservationStart?: Date;
    } = {},
  ): Promise<void> {
    const reconciled = await reconcileBookingPageBlockingCalendars(page);
    const destinationReason = destinationReadinessReason(
      reconciled.destinationCalendarId as string,
      await loadDestinationCatalog(reconciled.userId.toString()),
    );
    if (destinationReason) {
      throw bookingError("SLOT_UNAVAILABLE", GUEST_PAGE_NOT_ACCEPTING_BOOKINGS);
    }
    const now = new Date();
    // Offered times skip minimum notice; the slot engine below still drops
    // ones that have started.
    const minNoticeMs = page.offeredWindows
      ? 0
      : reconciled.minNoticeHours * 60 * 60 * 1000;
    if (slotStart.getTime() < now.getTime() + minNoticeMs) {
      throw slotNoLongerAvailable();
    }

    const context = slotContextWindows(page, slotStart, slotEnd);
    const availability = await this.calendarBooking.getAvailability(
      reconciled.userId.toString(),
      {
        calendarIds: reconciled.blockingCalendarIds,
        start: DateTimeSchema.parse(context.busy.start.toISOString()),
        end: DateTimeSchema.parse(context.busy.end.toISOString()),
        ...(options.excludeEventIds
          ? { excludeEventIds: options.excludeEventIds }
          : {}),
      },
    );
    if (!availability.bookable) {
      throw bookingError(
        "SLOT_UNAVAILABLE",
        "Meeting is temporarily unavailable",
      );
    }

    const confirmed = await confirmedIntervalsForWindow(
      page,
      context.bookings.start,
      context.bookings.end,
      options.omitReservationStart,
    );
    const durationMinutes = Math.round(
      (slotEnd.getTime() - slotStart.getTime()) / 60_000,
    );
    const allowedStarts = new Set(
      computeBookingSlots(
        slotEngineInputForPage(page, durationMinutes, availability, confirmed, {
          now,
          windowStart: slotStart,
          windowEnd: slotEnd,
        }),
      ).map((start) => Date.parse(start)),
    );
    if (!allowedStarts.has(slotStart.getTime())) {
      throw slotNoLongerAvailable();
    }
  }

  async beginPaidCheckout(
    slug: string,
    raw: unknown,
  ): Promise<{ checkoutUrl: string }> {
    const stripe = meetStripeGateway();
    const paymentMethodConfiguration = CONFIG.MEET_STRIPE_PAYMENT_CONFIGURATION;
    if (!stripe || !paymentMethodConfiguration || !acceptsNewMeetCheckouts()) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "Payments are temporarily unavailable.",
      );
    }
    const { token, expectedPrice, ...input } =
      MeetCheckoutInputSchema.parse(raw);
    if (input.oneTimeToken) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "Paid meetings need the regular booking link.",
      );
    }
    const page = await resolveGuestPage(slug, undefined);
    const access = await resolveMeetAccess(page.userId);
    const type = findPublicMeetingType(
      meetingTypesForMeetAccess(page, access),
      input.meetingTypeId,
    );
    if (
      // Only a subscription or active Meetings payment trial permits new paid bookings.
      !accessAllowsPaidBookings(access) ||
      !type?.paymentPrice ||
      !page.stripeMerchantId ||
      !(await stripe.hostCanCharge(page.stripeMerchantId))
    ) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "This meeting is not accepting payments.",
      );
    }
    if (expectedPrice.amountMinor !== type.paymentPrice.amountMinor) {
      throw bookingError(
        "PAYMENT_REQUIRED",
        "The price changed. Reload to review the new amount.",
      );
    }
    assertGuestEmail(input.guestEmail);
    assertPinnedDuration(input.durationMinutes, type.durationMinutes);
    const start = new Date(input.slotStart);
    const end = slotEndForStart(start, type.durationMinutes);
    const statusTokenHash = hashCancelToken(token);
    let op =
      await bookingOperationRepository.findByPaymentTokenHash(statusTokenHash);
    if (!op) {
      const guestAnswers = resolveGuestAnswers(
        type.questions ?? [],
        input.answers ?? [],
      );
      if (!guestAnswers.ok) {
        throw bookingError("INVALID_INPUT", guestAnswers.message);
      }
      // Stripe requires at least 30 minutes. Allow time for network/clock
      // differences and do not charge if the meeting is about to start.
      const expiresAt = new Date(
        Date.now() + (MEET_CHECKOUT_HOLD_SECONDS + 120) * 1000,
      );
      if (
        start.getTime() <
        expiresAt.getTime() + page.minNoticeHours * 3600000 + 120000
      ) {
        throw bookingError(
          "SLOT_UNAVAILABLE",
          "Pick a later time to allow for payment.",
        );
      }
      await this.assertSlotAvailable(page, start, end);
      op = await bookingOperationRepository.insertPaymentHold({
        _id: mongoService.objectId(),
        kind: "create",
        status: "awaiting_payment",
        pageId: page._id,
        userId: page.userId,
        reservationId: mongoService.objectId(),
        eventId: mongoService.objectId().toHexString(),
        calendarId: page.destinationCalendarId,
        slotStart: start,
        slotEnd: end,
        guestName: input.guestName,
        guestEmail: input.guestEmail,
        notes: input.notes?.trim() ?? null,
        ...answersSnapshot(guestAnswers.answers),
        guestTimeZone: input.guestTimeZone,
        cancelToken: generateCancelToken(),
        meetingTypeId: type.id,
        meetingTypeLabel: type.label,
        payment: {
          ...type.paymentPrice,
          stripeAccountId: page.stripeMerchantId,
          checkoutSlug: page.bookingSlug ?? slug,
          statusTokenHash,
          livemode: meetIsLiveMode(),
          expiresAt,
        },
      });
    }
    const payment = op.payment;
    if (
      !payment ||
      op.status !== "awaiting_payment" ||
      !op.pageId.equals(page._id) ||
      op.slotStart.getTime() !== start.getTime() ||
      op.meetingTypeId !== type.id ||
      op.guestEmail !== input.guestEmail ||
      payment.livemode !== meetIsLiveMode() ||
      payment.stripeAccountId !== page.stripeMerchantId ||
      payment.amountMinor !== expectedPrice.amountMinor ||
      payment.expiresAt.getTime() <= Date.now()
    ) {
      throw slotNoLongerAvailable();
    }
    if (
      await this.losesOverlapClaim(
        page._id,
        start,
        end,
        op._id,
        op.reservationId,
      )
    ) {
      if (!payment.sessionId) {
        await bookingOperationRepository.releaseUnpaidOperation(
          op._id,
          undefined,
        );
      }
      throw slotNoLongerAvailable();
    }
    const returnPage = new URL(
      `/meet/${payment.checkoutSlug}`,
      CONFIG.FRONTEND_URL,
    );
    // The browser keeps the bearer token in same-tab session storage.
    returnPage.hash = "meet-payment=return";
    const cancelPage = new URL(returnPage);
    cancelPage.hash = "meet-payment=cancel";
    const checkout = payment.sessionId
      ? await stripe.retrieveCheckout(
          payment.stripeAccountId,
          payment.sessionId,
        )
      : await stripe.createCheckout(payment.stripeAccountId, {
          attemptId: op._id.toHexString(),
          meetingLabel: op.meetingTypeLabel ?? "Meeting",
          amountMinor: payment.amountMinor,
          paymentMethodConfiguration,
          currency: payment.currency,
          expiresAtSeconds: Math.floor(payment.expiresAt.getTime() / 1000),
          successUrl: returnPage.href,
          cancelUrl: cancelPage.href,
        });
    if (checkout.status !== "open" || !checkout.url) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "This checkout is no longer open.",
      );
    }
    // A session whose ID could not be persisted is never shown to a guest.
    if (
      !(await bookingOperationRepository.attachPaymentSession(
        op._id,
        checkout.id,
      ))
    ) {
      throw slotNoLongerAvailable();
    }
    return { checkoutUrl: checkout.url };
  }

  async cancelUnpaidCheckout(
    rawToken: unknown,
  ): Promise<ReturnType<typeof MeetCheckoutStatusSchema.parse>> {
    const token = MeetPaymentTokenSchema.parse(rawToken);
    const op = await bookingOperationRepository.findByPaymentTokenHash(
      hashCancelToken(token),
    );
    if (!op?.payment) throw reservationNotFound();
    if (op.status === "awaiting_payment") await cancelUnpaidMeetCheckout(op);
    return this.getCheckoutStatus(token);
  }

  async getCheckoutStatus(
    rawToken: unknown,
  ): Promise<ReturnType<typeof MeetCheckoutStatusSchema.parse>> {
    const token = MeetPaymentTokenSchema.parse(rawToken);
    const op = await bookingOperationRepository.findByPaymentTokenHash(
      hashCancelToken(token),
    );
    if (!op?.payment) throw reservationNotFound();
    if (op.status === "confirmed") {
      return { state: "booked", reservation: this.toCreateResponse(op) };
    }
    if (op.status === "compensated") {
      if (!op.payment.paymentIntentId) return { state: "expired" };
      if (op.payment.refundStatus === "succeeded") return { state: "refunded" };
      if (op.payment.refundStatus === "failed")
        return { state: "refund_failed" };
      return { state: "refunding" };
    }
    return { state: "pending" };
  }

  async createReservation(slug: string, rawInput: unknown) {
    const input = CreateBookingReservationInputSchema.parse(rawInput);
    const page = await resolveGuestPage(slug, input.oneTimeToken, {
      allowUsedOneTimeLink: true,
    });
    const access = await resolveMeetAccess(page.userId);
    if (access === "blocked") {
      throw bookingError("SLOT_UNAVAILABLE", GUEST_PAGE_NOT_ACCEPTING_BOOKINGS);
    }
    assertGuestEmail(input.guestEmail);
    const meetingType = findPublicMeetingType(
      meetingTypesForMeetAccess(page, access),
      input.meetingTypeId,
    );
    if (!meetingType) throw slotNoLongerAvailable();
    if (meetingType.paymentPrice) {
      throw bookingError("PAYMENT_REQUIRED", "Pay to confirm this meeting.");
    }
    assertPinnedDuration(input.durationMinutes, meetingType.durationMinutes);
    const guestAnswers = resolveGuestAnswers(
      meetingType.questions ?? [],
      input.answers ?? [],
    );
    if (!guestAnswers.ok) {
      throw bookingError("INVALID_INPUT", guestAnswers.message);
    }

    const slotStart = new Date(input.slotStart);
    const slotEnd = slotEndForStart(slotStart, input.durationMinutes);

    const existingIntent =
      await bookingOperationRepository.findActiveCreateByIntent(
        page._id,
        slotStart,
        input.guestEmail,
      );
    if (existingIntent?.payment) {
      throw bookingError(
        "PAYMENT_REQUIRED",
        "Use the payment confirmation to check this meeting.",
      );
    }
    if (existingIntent) {
      return this.resumeCreateOperation(page, existingIntent);
    }

    const overlapping =
      await bookingReservationRepository.listConfirmedOverlapping(
        page._id,
        slotStart,
        slotEnd,
      );
    for (const overlappingId of overlapping) {
      const existing =
        await bookingReservationRepository.findById(overlappingId);
      if (
        existing &&
        existing.slotStart.getTime() === slotStart.getTime() &&
        existing.guestEmail === input.guestEmail
      ) {
        const createOp =
          await bookingOperationRepository.findCreateByReservationId(
            existing._id,
          );
        if (createOp?.payment) {
          throw bookingError(
            "PAYMENT_REQUIRED",
            "Use the payment confirmation to check this meeting.",
          );
        }
        if (createOp) {
          return this.toCreateResponse(createOp);
        }
      }
    }

    if (
      input.oneTimeToken &&
      findOneTimeLink(page, input.oneTimeToken)?.usedAt
    ) {
      throw bookingError("ONE_TIME_LINK_USED", ONE_TIME_LINK_USED_MESSAGE);
    }

    await this.assertSlotAvailable(page, slotStart, slotEnd);

    const cancelToken = generateCancelToken();
    const reservationId = mongoService.objectId();
    const eventId = EventIdSchema.parse(mongoService.objectId().toHexString());
    const operation = await bookingOperationRepository.insertCreate({
      _id: mongoService.objectId(),
      kind: "create",
      status: "pending",
      reservationId,
      pageId: page._id,
      userId: page.userId,
      calendarId: page.destinationCalendarId,
      eventId,
      slotStart,
      slotEnd,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      notes: input.notes?.trim() ?? null,
      ...answersSnapshot(guestAnswers.answers),
      guestTimeZone: input.guestTimeZone,
      cancelToken,
      meetingTypeId: meetingType.id,
      meetingTypeLabel: meetingType.label,
    });
    const response = await this.resumeCreateOperation(page, operation);
    if (input.oneTimeToken) {
      // Used up only once the booking stands. Two guests racing the same
      // link in the same second could both book; a link is for one person.
      await bookingPageRepository.markOneTimeLinkUsed(
        page._id,
        hashCancelToken(input.oneTimeToken),
      );
    }
    return response;
  }

  async getPublicReservation(
    reservationId: ObjectId,
    token: string,
  ): Promise<PublicGetBookingReservationResponse> {
    const reservation = await loadGuestReadAuthorizedReservation(
      reservationId,
      token,
    );

    const page = await resolveReservationPublicPage(reservation);
    return presentReservation(
      reservation,
      page,
      await getHostDisplayName(page.userId),
    );
  }

  async patchPublicReservation(reservationId: ObjectId, rawInput: unknown) {
    const input = PatchBookingReservationInputSchema.parse(rawInput);
    const reservation = await loadGuestAuthorizedReservation(
      reservationId,
      input.token,
    );

    if (reservationClosedForGuestMutation(reservation)) {
      throw reservationNotFound();
    }

    const page = await resolveReservationPublicPage(reservation);

    const guestName = input.name ?? reservation.guestName;
    const notes = nextGuestNotes(input.notes, reservation.notes);
    const hostDisplayName = await getHostDisplayName(page.userId);
    const { cancelUrl, rescheduleUrl } = guestActionUrls(
      reservationId.toString(),
      input.token,
    );

    const inFlight = await inFlightForGuestMutation(
      reservationId,
      "reschedule",
    );

    let operation: EditBookingOperationRecord;
    try {
      operation =
        inFlight?.kind === "edit"
          ? inFlight
          : await bookingOperationRepository.insertEdit({
              _id: mongoService.objectId(),
              kind: "edit",
              status: "pending",
              reservationId,
              pageId: page._id,
              userId: page.userId,
              calendarId: page.destinationCalendarId,
              eventId: reservation.calendarEventId,
              guestName,
              notes,
              cancelToken: input.token,
            });
    } catch (error) {
      throw await inFlightInsertConflict(reservationId, error);
    }

    if (operation.guestName !== guestName || operation.notes !== notes) {
      throw reservationConflict();
    }

    return this.resumeEditOperation(
      page,
      reservation,
      operation,
      hostDisplayName,
      cancelUrl,
      rescheduleUrl,
    );
  }

  async rescheduleReservation(reservationId: ObjectId, rawInput: unknown) {
    guestTokenFrom(rawInput);
    const input = RescheduleBookingReservationInputSchema.parse(rawInput);
    const reservation = await loadGuestAuthorizedReservation(
      reservationId,
      input.token,
    );
    if (reservationClosedForGuestMutation(reservation)) {
      throw reservationNotFound();
    }
    const page = await resolveReservationPublicPage(reservation);
    await assertHostAllowsGuestWrites(page.userId);
    // A moved meeting keeps its own length. Clients that predate meeting
    // types send the page duration, which is accepted and then ignored.
    const ownMinutes = durationMinutesForReservation(
      reservation,
      page.durationMinutes,
    );
    if (input.durationMinutes !== page.durationMinutes) {
      assertPinnedDuration(input.durationMinutes, ownMinutes);
    }

    const slotStart = new Date(input.slotStart);
    const slotEnd = slotEndForStart(slotStart, ownMinutes);
    const hostDisplayName = await getHostDisplayName(page.userId);

    if (slotStart.getTime() === reservation.slotStart.getTime()) {
      return presentRescheduled(reservation, page, hostDisplayName);
    }

    const inFlight = await inFlightForGuestMutation(reservationId, "edit");
    if (
      inFlight?.kind === "reschedule" &&
      inFlight.slotStart.getTime() !== slotStart.getTime()
    ) {
      throw reservationConflict();
    }

    await this.assertSlotAvailable(page, slotStart, slotEnd, {
      excludeEventIds: reservation.calendarEventId
        ? [reservation.calendarEventId as EventId]
        : undefined,
      omitReservationStart: reservation.slotStart,
    });

    let operation: RescheduleBookingOperationRecord;
    try {
      operation =
        inFlight?.kind === "reschedule"
          ? inFlight
          : await bookingOperationRepository.insertReschedule({
              _id: mongoService.objectId(),
              kind: "reschedule",
              status: "pending",
              reservationId,
              pageId: page._id,
              userId: page.userId,
              calendarId: page.destinationCalendarId,
              eventId: reservation.calendarEventId,
              slotStart,
              slotEnd,
              previousSlotStart: reservation.slotStart,
              previousSlotEnd: reservation.slotEnd,
              guestTimeZone: input.guestTimeZone,
              ...(input.reason ? { reason: input.reason } : {}),
            });
    } catch (error) {
      throw await inFlightInsertConflict(reservationId, error);
    }

    if (operation.slotStart.getTime() !== slotStart.getTime()) {
      throw reservationConflict();
    }

    return this.resumeRescheduleOperation(
      page,
      reservation,
      operation,
      hostDisplayName,
    );
  }

  async cancelReservation(
    reservationId: ObjectId,
    rawInput: unknown,
  ): Promise<void> {
    const { token, reason } =
      CancelBookingReservationInputSchema.parse(rawInput);
    const reservation = await loadGuestAuthorizedReservation(
      reservationId,
      token,
    );
    if (reservation.status === "cancelled") {
      throw reservationNotFound();
    }
    await this.finalizeCancel(reservation, undefined, reason || undefined);
  }

  /**
   * The confirmed booking behind this host's calendar event, if any. The
   * host's delete uses it to email the guest the cancellation and to name
   * them in the "Deleted" confirmation.
   */
  async findConfirmedBookingForHostEvent(
    userId: string,
    calendarEventId: string,
  ): Promise<BookingReservationRecord | null> {
    const reservation =
      await bookingReservationRepository.findConfirmedByCalendarEventId(
        calendarEventId,
      );
    if (!reservation) return null;
    const page = await bookingPageRepository.findById(reservation.pageId);
    return page?.userId.toHexString() === userId ? reservation : null;
  }

  /**
   * Booking events are single-instance only. When the host deletes that event
   * in Compass, drop the linked reservation without a second calendar delete.
   */
  async cancelReservationForHostDeletedEvent(
    calendarEventId: string,
  ): Promise<void> {
    const reservation =
      await bookingReservationRepository.findConfirmedByCalendarEventId(
        calendarEventId,
      );
    if (!reservation) {
      return;
    }
    await bookingReservationRepository.markCancelled(reservation._id);
    await bookingReservationRepository.clearCalendarEventId(reservation._id);
    const page = await bookingPageRepository.findById(reservation.pageId);
    if (page) {
      await deleteZoomMeeting(page.userId, reservation.zoomMeetingId);
    }
  }

  async recoverDueOperations(): Promise<void> {
    try {
      await reconcileMeetPayments();
    } catch {
      // Stripe reconciliation cannot stop the ordinary booking recovery loop.
      logger.warn("Could not scan Meet payments for reconciliation");
    }
    const leaseUntil = new Date(Date.now() + BOOKING_OPERATION_CLAIM_LEASE_MS);
    const due = await bookingOperationRepository.claimDue(
      BOOKING_OPERATION_RETRY_BATCH_SIZE,
      leaseUntil,
    );
    for (const operation of due) {
      if (operation.attemptCount >= BOOKING_OPERATION_MAX_ATTEMPTS) {
        if (operation.kind === "create" && operation.payment?.paymentIntentId) {
          // A booking can be confirmed before its operation gets stamped. Do
          // not delete it or refund it if recovery finds that booking intact.
          const reserved = await bookingReservationRepository.findById(
            operation.reservationId,
          );
          if (reserved?.status === "confirmed") {
            await bookingOperationRepository.markStatus(
              operation._id,
              "confirmed",
            );
          } else {
            await this.compensateCreateOperation(operation);
          }
        } else {
          await bookingOperationRepository.markFailed(
            operation._id,
            operation.lastError,
          );
        }
        continue;
      }
      try {
        // A switch rather than an if/else chain so a new operation kind is a
        // compile error here instead of silently landing in the last branch.
        switch (operation.kind) {
          case "create":
            await this.recoverCreateOperation(operation);
            break;
          case "cancel":
            await this.recoverCancelOperation(operation);
            break;
          case "edit":
            await this.recoverEditOperation(operation);
            break;
          case "reschedule":
            await this.recoverRescheduleOperation(operation);
            break;
        }
      } catch (error) {
        if (isSlotUnavailable(error)) {
          continue;
        }
        await scheduleOperationRetry(operation, error);
      }
    }
  }

  startRecoveryRetries = (): void => {
    if (this.#recoveryTimer) return;
    this.#runRecoveryCycle();
    this.#recoveryTimer = setInterval(() => {
      this.#runRecoveryCycle();
    }, BOOKING_OPERATION_RETRY_INTERVAL_MS);
    startBookingLifecycleHeartbeat();
  };

  stopRecoveryRetries = async (): Promise<void> => {
    stopBookingLifecycleHeartbeat();
    if (this.#recoveryTimer) {
      clearInterval(this.#recoveryTimer);
      this.#recoveryTimer = undefined;
    }
    await this.#pendingRecoveryCycle;
  };

  #recoveryTimer: ReturnType<typeof setInterval> | undefined;
  #pendingRecoveryCycle: Promise<void> | undefined;

  #runRecoveryCycle = (): void => {
    const cycle = this.recoverDueOperations().catch((error: unknown) => {
      logMongoNetworkError(
        logger,
        "Could not recover interrupted booking operations",
        error,
        error instanceof Error
          ? { message: error.message }
          : { error: String(error) },
      );
    });
    this.#pendingRecoveryCycle = cycle;
    void cycle.finally(() => {
      if (this.#pendingRecoveryCycle === cycle) {
        this.#pendingRecoveryCycle = undefined;
      }
    });
  };

  private toCreateResponse(operation: CreateBookingOperationRecord) {
    const { cancelUrl, rescheduleUrl } = guestActionUrls(
      operation.reservationId.toString(),
      operation.cancelToken,
    );
    return CreateBookingReservationResponseSchema.parse({
      reservationId: operation.reservationId.toString(),
      slotStart: operation.slotStart.toISOString(),
      slotEnd: operation.slotEnd.toISOString(),
      guestTimeZone: operation.guestTimeZone,
      cancelUrl,
      rescheduleUrl,
    });
  }

  /**
   * What a failed provider update means for the operation, and the error to
   * throw for it. A recurrence conflict is terminal - the guest is asked to
   * try again - while anything else is left for the recovery loop. Edit and
   * reschedule submit through the same call, so they answer it the same way.
   */
  private async bookingEventUpdateFailure(
    operation: EditBookingOperationRecord | RescheduleBookingOperationRecord,
    error: unknown,
  ): Promise<unknown> {
    if (
      error instanceof EventMutationException &&
      error.mutationCode === "RECURRENCE_CONFLICT"
    ) {
      await bookingOperationRepository.markStatus(operation._id, "compensated");
      return reservationConflict();
    }
    await scheduleOperationRetry(operation, error);
    return error;
  }

  private async recoverEditOperation(
    operation: EditBookingOperationRecord,
  ): Promise<void> {
    const page = await bookingPageRepository.findById(operation.pageId);
    const reservation = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (
      !page?.bookingSlug ||
      !reservation ||
      reservationClosedForGuestMutation(reservation)
    ) {
      await bookingOperationRepository.markStatus(operation._id, "compensated");
      return;
    }
    const hostDisplayName = await getHostDisplayName(page.userId);
    const { cancelUrl, rescheduleUrl } = guestActionUrls(
      reservation._id.toString(),
      operation.cancelToken,
    );
    await this.resumeEditOperation(
      { ...page, bookingSlug: page.bookingSlug },
      reservation,
      operation,
      hostDisplayName,
      cancelUrl,
      rescheduleUrl,
    );
  }

  private async resumeEditOperation(
    page: BookingPageRecord & { bookingSlug: string },
    reservation: BookingReservationRecord,
    operation: EditBookingOperationRecord,
    hostDisplayName: string,
    cancelUrl: string,
    rescheduleUrl: string,
  ) {
    if (operationIsSpent(operation)) {
      await bookingOperationRepository.markStatus(operation._id, "compensated");
      throw reservationConflict();
    }

    const latest = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (
      latest &&
      latest.guestName === operation.guestName &&
      latest.notes === operation.notes &&
      operation.status === "submitted"
    ) {
      await bookingOperationRepository.markStatus(operation._id, "confirmed");
      return presentReservation(latest, page, hostDisplayName);
    }

    let current = operation;
    if (current.status === "pending" || current.status === "failed") {
      const eventId = reservation.calendarEventId ?? current.eventId;
      if (eventId) {
        try {
          await this.calendarBooking.updateBookingEvent(
            page.userId.toString(),
            {
              eventId: eventId as EventId,
              title: `${current.guestName} and ${hostDisplayName}`,
              description: bookingEventDescription(
                current.notes,
                cancelUrl,
                rescheduleUrl,
                await resolveBookingInviteAttribution(page),
                reservation.answers,
                reservation.zoomJoinUrl,
              ),
              location: bookingEventLocation(page, reservation.zoomJoinUrl),
              timeZone: page.timeZone,
              guest: {
                email: reservation.guestEmail,
                displayName: current.guestName,
              },
              operationId: current._id.toHexString(),
            },
          );
        } catch (error) {
          throw await this.bookingEventUpdateFailure(current, error);
        }
      }
      current = await markOperationSubmitted(current);
    }

    const updated = await bookingReservationRepository.updateGuestDetails(
      operation.reservationId,
      { guestName: current.guestName, notes: current.notes },
    );
    if (!updated) {
      throw reservationNotFound();
    }
    await bookingOperationRepository.markStatus(current._id, "confirmed");
    return presentReservation(updated, page, hostDisplayName);
  }

  private async recoverRescheduleOperation(
    operation: RescheduleBookingOperationRecord,
  ): Promise<void> {
    const page = await bookingPageRepository.findById(operation.pageId);
    const reservation = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (
      !page ||
      !reservation ||
      reservationClosedForGuestMutation(reservation)
    ) {
      await bookingOperationRepository.markStatus(operation._id, "compensated");
      return;
    }
    const hostDisplayName = await getHostDisplayName(page.userId);
    await this.resumeRescheduleOperation(
      page,
      reservation,
      operation,
      hostDisplayName,
    );
  }

  private async resumeRescheduleOperation(
    page: BookingPageRecord,
    reservation: BookingReservationRecord,
    operation: RescheduleBookingOperationRecord,
    hostDisplayName: string,
  ) {
    if (operationIsSpent(operation)) {
      await this.compensateRescheduleOperation(operation);
      throw slotNoLongerAvailable();
    }

    const latest = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (
      latest &&
      latest.slotStart.getTime() === operation.slotStart.getTime()
    ) {
      if (operation.status !== "confirmed") {
        await bookingOperationRepository.markStatus(operation._id, "confirmed");
      }
      return presentRescheduled(latest, page, hostDisplayName);
    }

    let current = operation;
    if (current.status === "pending" || current.status === "failed") {
      await this.afterOverlapClaim();
      if (
        await this.losesOverlapClaim(
          page._id,
          current.slotStart,
          current.slotEnd,
          current._id,
          current.reservationId,
        )
      ) {
        await bookingOperationRepository.markStatus(current._id, "compensated");
        throw slotNoLongerAvailable();
      }
      if (reservation.calendarEventId) {
        try {
          await this.calendarBooking.updateBookingEvent(
            page.userId.toString(),
            {
              eventId: reservation.calendarEventId as EventId,
              start: DateTimeSchema.parse(current.slotStart.toISOString()),
              end: DateTimeSchema.parse(current.slotEnd.toISOString()),
              timeZone: page.timeZone,
              guest: {
                email: reservation.guestEmail,
                displayName: reservation.guestName,
              },
              operationId: current._id.toHexString(),
            },
          );
        } catch (error) {
          throw await this.bookingEventUpdateFailure(current, error);
        }
      }
      current = await markOperationSubmitted(current);
    }

    try {
      const updated = await bookingReservationRepository.updateSlotTimes(
        operation.reservationId,
        {
          slotStart: current.slotStart,
          slotEnd: current.slotEnd,
          guestTimeZone: current.guestTimeZone,
        },
        current.previousSlotStart,
        {
          announceGuestReschedule: {
            previousSlotStart: current.previousSlotStart,
            previousSlotEnd: current.previousSlotEnd,
            reason: current.reason,
          },
        },
      );
      if (!updated) {
        const stored = await bookingReservationRepository.findById(
          operation.reservationId,
        );
        if (
          stored &&
          stored.slotStart.getTime() === current.slotStart.getTime()
        ) {
          await bookingOperationRepository.markStatus(current._id, "confirmed");
          return presentRescheduled(stored, page, hostDisplayName);
        }
        throw reservationConflict();
      }
      await bookingOperationRepository.markStatus(current._id, "confirmed");
      await moveZoomMeeting(page, updated);
      await notifyByEmail(page, updated._id);
      return presentRescheduled(updated, page, hostDisplayName);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        await this.compensateRescheduleOperation(current);
        throw slotNoLongerAvailable();
      }
      throw error;
    }
  }

  private async compensateRescheduleOperation(
    operation: RescheduleBookingOperationRecord,
  ): Promise<void> {
    await bookingOperationRepository.markStatus(operation._id, "compensating");
    const reservation = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    const page = await bookingPageRepository.findById(operation.pageId);
    const eventId = reservation?.calendarEventId ?? operation.eventId;
    if (eventId && reservation) {
      try {
        await this.calendarBooking.updateBookingEvent(
          operation.userId.toString(),
          {
            eventId: eventId as EventId,
            start: DateTimeSchema.parse(
              operation.previousSlotStart.toISOString(),
            ),
            end: DateTimeSchema.parse(operation.previousSlotEnd.toISOString()),
            timeZone: page?.timeZone ?? reservation.guestTimeZone,
            guest: {
              email: reservation.guestEmail,
              displayName: reservation.guestName,
            },
            operationId: `${operation._id.toHexString()}:revert`,
          },
        );
      } catch (compensationError: unknown) {
        await scheduleOperationRetry(operation, compensationError);
        return;
      }
    }
    if (
      reservation &&
      reservation.slotStart.getTime() === operation.slotStart.getTime()
    ) {
      await bookingReservationRepository.updateSlotTimes(
        operation.reservationId,
        {
          slotStart: operation.previousSlotStart,
          slotEnd: operation.previousSlotEnd,
          guestTimeZone: operation.guestTimeZone,
        },
        operation.slotStart,
      );
    }
    await bookingOperationRepository.markStatus(operation._id, "compensated");
  }

  private async recoverCreateOperation(
    operation: CreateBookingOperationRecord,
  ): Promise<void> {
    const page = await bookingPageRepository.findById(operation.pageId);
    if (!page) {
      await this.compensateCreateOperation(operation);
      return;
    }
    try {
      await this.resumeCreateOperation(page, operation);
    } catch (error) {
      if (isSlotUnavailable(error)) {
        if (operation.payment?.paymentIntentId) {
          const current = await bookingOperationRepository.findById(
            operation._id,
          );
          if (
            current?.kind === "create" &&
            current.status !== "confirmed" &&
            !operationIsSpent(current)
          ) {
            await this.compensateCreateOperation(current);
          }
        }
        return;
      }
      throw error;
    }
  }

  private async recoverCancelOperation(
    operation: CancelBookingOperationRecord,
  ): Promise<void> {
    const reservation = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (!reservation) {
      if (operation.eventId) {
        await this.calendarBooking.deleteBookingEvent(
          operation.userId.toString(),
          { eventId: operation.eventId as EventId },
        );
      }
      await bookingOperationRepository.markStatus(operation._id, "confirmed");
      return;
    }
    await this.finalizeCancel(reservation, operation);
  }

  private async resumeCreateOperation(
    page: BookingPageRecord,
    operation: CreateBookingOperationRecord,
  ) {
    // A paid hold only enters the normal create/recovery flow after the
    // Connect event has durably recorded a verified PaymentIntent.
    if (operation.payment && !operation.payment.paymentIntentId) {
      throw slotNoLongerAvailable();
    }

    if (!operation.payment && operationIsSpent(operation)) {
      await this.compensateCreateOperation(operation);
      throw slotNoLongerAvailable();
    }

    const existingReservation = await bookingReservationRepository.findById(
      operation.reservationId,
    );
    if (existingReservation?.status === "confirmed") {
      if (operation.status !== "confirmed") {
        await bookingOperationRepository.markStatus(operation._id, "confirmed");
      }
      return this.toCreateResponse(operation);
    }

    if (operation.payment && operationIsSpent(operation)) {
      if (operation.status === "compensating") {
        await this.compensateCreateOperation(operation);
      }
      throw slotNoLongerAvailable();
    }

    if (operation.payment && !page.enabled) {
      throw slotNoLongerAvailable();
    }

    let current = operation;
    if (current.status === "pending" || current.status === "failed") {
      const access = await resolveMeetAccess(page.userId);
      if (
        access === "blocked" ||
        (access === "free" &&
          !findPublicMeetingType(
            meetingTypesForMeetAccess(page, access),
            current.meetingTypeId,
          ))
      ) {
        await this.compensateCreateOperation(current);
        throw slotNoLongerAvailable();
      }
      await this.afterOverlapClaim();
      if (
        await this.losesOverlapClaim(
          page._id,
          current.slotStart,
          current.slotEnd,
          current._id,
          current.reservationId,
        )
      ) {
        if (current.status === "pending") {
          await bookingOperationRepository.markStatus(
            current._id,
            "compensated",
          );
        } else {
          await this.compensateCreateOperation(current);
        }
        throw slotNoLongerAvailable();
      }
      await this.assertSlotAvailable(page, current.slotStart, current.slotEnd, {
        excludeEventIds: [current.eventId as EventId],
      });
      const hostDisplayName = await getHostDisplayName(page.userId);
      const conference = await resolveBookingDestinationConference(page);
      const { cancelUrl, rescheduleUrl } = guestActionUrls(
        current.reservationId.toString(),
        current.cancelToken,
      );
      const title = `${current.guestName} and ${hostDisplayName}`;
      try {
        if (conference === "zoom" && !current.zoomJoinUrl) {
          const meeting = await zoomService.createMeeting(page.userId, {
            topic: title,
            start: current.slotStart,
            durationMinutes: minutesBetween(current.slotStart, current.slotEnd),
            timeZone: page.timeZone,
          });
          const zoom = {
            zoomMeetingId: meeting.meetingId,
            zoomJoinUrl: meeting.joinUrl,
          };
          await bookingOperationRepository.setZoomMeeting(current._id, zoom);
          current = { ...current, ...zoom };
        }
        await this.calendarBooking.createBookingEvent(page.userId.toString(), {
          calendarId: page.destinationCalendarId,
          eventId: current.eventId as EventId,
          title,
          description: bookingEventDescription(
            current.notes,
            cancelUrl,
            rescheduleUrl,
            await resolveBookingInviteAttribution(page),
            current.answers,
            current.zoomJoinUrl,
          ),
          location: bookingEventLocation(page, current.zoomJoinUrl),
          start: DateTimeSchema.parse(current.slotStart.toISOString()),
          end: DateTimeSchema.parse(current.slotEnd.toISOString()),
          timeZone: page.timeZone,
          guest: {
            email: current.guestEmail,
            displayName: current.guestName,
          },
          createConference: conference === "meet" || conference === "teams",
        });
      } catch (error) {
        await scheduleOperationRetry(current, error);
        throw error;
      }
      current = await markOperationSubmitted(current);
    }

    try {
      const alreadyInserted = await bookingReservationRepository.findById(
        current.reservationId,
      );
      if (!alreadyInserted) {
        await bookingReservationRepository.insert({
          _id: current.reservationId,
          pageId: page._id,
          slotStart: current.slotStart,
          slotEnd: current.slotEnd,
          guestName: current.guestName,
          guestEmail: current.guestEmail,
          notes: current.notes,
          ...answersSnapshot(current.answers ?? []),
          guestTimeZone: current.guestTimeZone,
          ...meetingTypeSnapshot(current),
          ...zoomMeetingSnapshot(current),
          status: "confirmed",
          calendarEventId: current.eventId,
          cancelTokenHash: hashCancelToken(current.cancelToken),
        });
      }
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error;
      }
      const inserted = await bookingReservationRepository.findById(
        current.reservationId,
      );
      if (!inserted) {
        await this.compensateCreateOperation(current);
        throw slotNoLongerAvailable();
      }
    }

    const overlapping =
      await bookingReservationRepository.listConfirmedOverlapping(
        page._id,
        current.slotStart,
        current.slotEnd,
      );
    if (overlapping.some((id) => !id.equals(current.reservationId))) {
      await this.compensateCreateOperation(current);
      throw slotNoLongerAvailable();
    }

    await bookingOperationRepository.markStatus(current._id, "confirmed");
    await notifyByEmail(page, current.reservationId);
    return this.toCreateResponse(current);
  }

  private async compensateCreateOperation(
    operation: CreateBookingOperationRecord,
  ): Promise<void> {
    await bookingOperationRepository.markStatus(operation._id, "compensating");
    await bookingReservationRepository.deleteById(operation.reservationId);
    const principal = toSyncPrincipal(operation.userId.toString());
    try {
      await this.calendarBooking.deleteBookingEvent(
        operation.userId.toString(),
        { eventId: operation.eventId as EventId },
      );
      await deleteZoomMeeting(operation.userId, operation.zoomMeetingId);
      await bookingOperationRepository.markStatus(operation._id, "compensated");
    } catch (compensationError: unknown) {
      publicBookingCompensationLog.failed(compensationError, {
        tenantId: principal.tenantId,
        principalId: principal.principalId,
        calendarId: operation.calendarId,
        eventId: operation.eventId,
        slotStart: operation.slotStart.toISOString(),
      });
      await scheduleOperationRetry(operation, compensationError);
    }
  }

  private async finalizeCancel(
    reservation: BookingReservationRecord,
    existingOperation?: CancelBookingOperationRecord,
    cancelReason?: string,
  ): Promise<void> {
    const page = await resolveReservationPage(reservation);
    let operation = existingOperation;
    if (!operation) {
      try {
        operation = await bookingOperationRepository.insertCancel({
          _id: mongoService.objectId(),
          kind: "cancel",
          status: "pending",
          reservationId: reservation._id,
          pageId: reservation.pageId,
          userId: page.userId,
          calendarId: page.destinationCalendarId,
          eventId: reservation.calendarEventId,
        });
      } catch (error) {
        if (!isDuplicateKeyError(error)) {
          throw error;
        }
        const existing =
          await bookingOperationRepository.findInFlightByReservationId(
            reservation._id,
          );
        if (existing?.kind === "reschedule") {
          throw reservationConflict();
        }
        if (existing?.kind === "cancel") {
          operation = existing;
        } else {
          throw error;
        }
      }
    }

    if (!operation) {
      throw reservationConflict();
    }

    if (reservation.status === "confirmed") {
      await bookingReservationRepository.markCancelling(
        reservation._id,
        cancelReason,
      );
    }

    const latest = await bookingReservationRepository.findById(reservation._id);
    if (!latest) {
      await bookingOperationRepository.markStatus(operation._id, "confirmed");
      return;
    }

    if (latest.status === "cancelled" && !latest.calendarEventId) {
      await bookingOperationRepository.markStatus(operation._id, "confirmed");
      return;
    }

    const eventId = latest.calendarEventId ?? operation.eventId;
    if (eventId) {
      try {
        await this.calendarBooking.deleteBookingEvent(page.userId.toString(), {
          eventId: eventId as EventId,
        });
      } catch (error) {
        await scheduleOperationRetry(operation, error);
        throw error;
      }
    }

    await bookingReservationRepository.markCancelled(reservation._id, {
      announceGuestCancel: true,
    });
    await bookingReservationRepository.clearCalendarEventId(reservation._id);
    await deleteZoomMeeting(page.userId, latest.zoomMeetingId);
    await bookingOperationRepository.markStatus(operation._id, "confirmed");
    await notifyByEmail(page, reservation._id);
  }
}

export default new PublicBookingService();
