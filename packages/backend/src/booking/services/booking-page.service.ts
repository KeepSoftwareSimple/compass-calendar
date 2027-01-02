import { type ObjectId } from "mongodb";
import { allocateBookingSlug } from "@core/booking/allocate-booking-slug";
import { mergeOfferedWindows } from "@core/booking/availability-message";
import { nextOptedOutBlockingCalendarIds } from "@core/booking/merge-blocking-calendars";
import {
  type AdminGetBookingPageResult,
  type AdminPutBookingPageInput,
  AdminPutBookingPageInputSchema,
  BookingAddressAvailabilityInputSchema,
  type BookingAddressAvailabilityResponse,
  type BookingNewMeetingsClaimResponse,
  BookingNewMeetingsClaimResponseSchema,
  buildDefaultAdminPutInput,
  CreateBookingOneTimeLinkInputSchema,
  type CreateBookingOneTimeLinkResponse,
  CreateBookingOneTimeLinkResponseSchema,
} from "@core/types/booking.contracts";
import { type TimeZone, TimeZoneSchema } from "@core/types/domain-primitives";
import dayjs from "@core/util/date/dayjs";
import { isDuplicateKeyError } from "@core/util/mongo-duplicate-key.util";
import { bookingError } from "@backend/booking/booking.error";
import {
  generateCancelToken,
  hashCancelToken,
} from "@backend/booking/booking-cancel-token";
import {
  buildBookingUrl,
  mapBookingPageRecordToAdminResponse,
  mapBookingPageRecordToSetupResponse,
  mapPutInputToRecordFields,
} from "@backend/booking/booking-page.mapper";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { bookingReservationRepository } from "@backend/booking/booking-reservation.repository";
import { bookingOwnerEmailHash } from "@backend/booking/booking-slug-retirement";
import {
  listEligibleBlockingCalendarIds,
  reconcileBookingPageBlockingCalendars,
} from "@backend/booking/services/booking-blocking-calendars";
import {
  destinationReadinessReason,
  loadDestinationCatalog,
} from "@backend/booking/services/booking-destination-readiness";
import { canRemoveBookingInviteAttribution } from "@backend/booking/services/booking-invite-attribution";
import {
  accessAllowsPaidBookings,
  resolveMeetAccess,
} from "@backend/booking/services/booking-readiness";
import { meetHostPaymentsStatus } from "@backend/booking/services/meet-payment-host.service";
import calendarService from "@backend/calendar/services/calendar.service";
import mongoService from "@backend/common/services/mongo.service";

const SLUG_ALLOCATION_MAX_ATTEMPTS = 8;
const FALLBACK_HOST_TIME_ZONE = TimeZoneSchema.parse("UTC");

type SlugSource = "requested" | "allocated";

const emailLocalPart = (email: string): string => email.split("@")[0] ?? email;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const resolveHostTimeZone = async (userId: ObjectId): Promise<TimeZone> => {
  const calendars = await calendarService.list(userId);
  const ranked = [
    ...calendars.filter((calendar) => calendar.isPrimary),
    ...calendars.filter((calendar) => !calendar.isPrimary),
  ];
  for (const calendar of ranked) {
    if (calendar.timeZone) {
      return TimeZoneSchema.parse(calendar.timeZone);
    }
  }
  return FALLBACK_HOST_TIME_ZONE;
};

const assertTimeZoneForEnable = (rawInput: unknown): void => {
  if (!isRecord(rawInput) || rawInput["enabled"] !== true) {
    return;
  }
  const timeZone = rawInput["timeZone"];
  if (typeof timeZone !== "string" || timeZone.trim() === "") {
    throw bookingError(
      "TIMEZONE_REQUIRED",
      "Choose a meeting timezone before enabling",
    );
  }
};

const assertHealthyWritableDestinationForEnable = async (
  userId: string,
  input: AdminPutBookingPageInput,
): Promise<void> => {
  const catalog = await loadDestinationCatalog(userId);
  const hasHealthyConnection = catalog.connections.some(
    (connection) => connection.state === "healthy",
  );
  if (!hasHealthyConnection) {
    throw bookingError(
      "CALENDAR_NOT_CONNECTED",
      "Connect a healthy calendar account before enabling your meeting page",
    );
  }

  if (
    destinationReadinessReason(input.destinationCalendarId as string, catalog)
  ) {
    throw bookingError(
      "DESTINATION_NOT_WRITABLE",
      "Destination calendar must be writable",
    );
  }

  const availabilityIds = new Set(
    catalog.calendars
      .filter((calendar) => calendar.capabilities.canReadBusy)
      .map((calendar) => calendar.id as string),
  );
  const localCalendar = await calendarService.getLocalCalendar(userId);
  if (localCalendar) {
    availabilityIds.add(localCalendar._id.toHexString());
  }
  const invalidBlocking = input.blockingCalendarIds.find(
    (calendarId) => !availabilityIds.has(calendarId as string),
  );
  if (invalidBlocking) {
    throw bookingError(
      "BLOCKING_CALENDAR_INVALID",
      "Blocking calendars must be readable for availability",
    );
  }
};

const suggestSlugForUser = async (userId: ObjectId): Promise<string> => {
  const user = await mongoService.user.findOne(
    { _id: userId },
    { projection: { name: 1, email: 1 } },
  );
  if (!user) {
    throw bookingError("INVALID_INPUT", "User not found");
  }

  const taken = await bookingPageRepository.listTakenSlugs();
  return allocateBookingSlug(
    user.name,
    emailLocalPart(user.email),
    userId.toString(),
    taken,
  );
};

/** Lets a person who deleted their account take their old address back. */
const claimantEmailHash = async (
  userId: ObjectId,
): Promise<string | undefined> =>
  bookingOwnerEmailHash(
    await mongoService.user.findOne(
      { _id: userId },
      {
        projection: {
          email: 1,
          emailConfirmedAt: 1,
          "google.googleId": 1,
          identities: 1,
        },
      },
    ),
  );

/** Old addresses a host keeps after a rename, so shared links keep working. */
const BOOKING_PREVIOUS_SLUGS_KEPT = 5;

const nextPreviousSlugs = (
  existing: BookingPageRecord | null,
  bookingSlug: string | undefined,
): { previousSlugs?: string[] } => {
  const oldSlug = existing?.bookingSlug;
  if (!oldSlug || !bookingSlug || oldSlug === bookingSlug) return {};
  const kept = (existing.previousSlugs ?? []).filter(
    (slug) => slug !== bookingSlug && slug !== oldSlug,
  );
  return {
    previousSlugs: [...kept, oldSlug].slice(-BOOKING_PREVIOUS_SLUGS_KEPT),
  };
};

const resolveSuggestedSlug = async (
  userId: ObjectId,
  bookingSlug: string | undefined,
): Promise<string> => bookingSlug ?? (await suggestSlugForUser(userId));

const toAdminResult = async (
  userId: ObjectId,
  saved: Awaited<ReturnType<typeof bookingPageRepository.upsertByUserId>>,
): Promise<AdminGetBookingPageResult> => {
  if (saved.enabled && saved.bookingSlug) {
    return mapBookingPageRecordToAdminResponse({
      ...saved,
      bookingSlug: saved.bookingSlug,
    });
  }

  return mapBookingPageRecordToSetupResponse(
    saved,
    await resolveSuggestedSlug(userId, saved.bookingSlug),
  );
};

const emptyNewMeetingsClaim = (): BookingNewMeetingsClaimResponse =>
  BookingNewMeetingsClaimResponseSchema.parse({
    count: 0,
    latest: null,
  });

class BookingPageService {
  async checkAddressAvailability(
    rawInput: unknown,
  ): Promise<BookingAddressAvailabilityResponse> {
    const { slug } = BookingAddressAvailabilityInputSchema.parse(rawInput);
    return { available: !(await bookingPageRepository.isSlugTaken(slug)) };
  }

  async getAdminPage(userId: ObjectId): Promise<AdminGetBookingPageResult> {
    const existing = await bookingPageRepository.findByUserId(userId);
    if (!existing) {
      const timeZone = await resolveHostTimeZone(userId);
      return {
        ...buildDefaultAdminPutInput(timeZone),
        isConfigured: false,
        suggestedSlug: await suggestSlugForUser(userId),
      };
    }

    const record = await reconcileBookingPageBlockingCalendars(existing);
    return toAdminResult(userId, record);
  }

  async putAdminPage(
    userId: ObjectId,
    rawInput: unknown,
  ): Promise<AdminGetBookingPageResult> {
    assertTimeZoneForEnable(rawInput);
    const input = AdminPutBookingPageInputSchema.parse(rawInput);
    if (input.enabled && input.weeklyAvailability.length === 0) {
      throw bookingError(
        "AVAILABILITY_REQUIRED",
        "Add weekly hours before turning on your meeting page",
      );
    }

    const access = await resolveMeetAccess(userId);
    if (input.enabled) {
      if (access === "blocked") {
        throw bookingError(
          "EMAIL_CONFIRMATION_REQUIRED",
          "Verify your email to publish your meeting link",
        );
      }
      await assertHealthyWritableDestinationForEnable(userId.toString(), input);
    }

    const existing = await bookingPageRepository.findByUserId(userId);
    const eligible = await listEligibleBlockingCalendarIds(userId);
    const optedOutBlockingCalendarIds = existing
      ? nextOptedOutBlockingCalendarIds({
          previousOptedOut: existing.optedOutBlockingCalendarIds ?? [],
          eligible: [...eligible, ...existing.blockingCalendarIds],
          submitted: input.blockingCalendarIds,
        })
      : [];
    const fields = mapPutInputToRecordFields(input, existing);
    const oldTypes = existing?.meetingTypes ?? [];
    const addsOrChangesPrice = fields.meetingTypes?.some(
      (type) =>
        type.paymentPrice &&
        oldTypes.find((old) => old.id === type.id)?.paymentPrice
          ?.amountMinor !== type.paymentPrice.amountMinor,
    );
    if (addsOrChangesPrice && !accessAllowsPaidBookings(access)) {
      throw bookingError(
        "BILLING_REQUIRED",
        "Start a paid-booking trial or subscribe to keep accepting payments.",
      );
    }
    if (
      addsOrChangesPrice &&
      (await meetHostPaymentsStatus(userId)) !== "ready"
    ) {
      throw bookingError(
        "PAYMENT_UNAVAILABLE",
        "Connect Stripe before setting a price for this meeting.",
      );
    }
    const previousAttributionChoice = existing?.hideInviteAttribution;
    if (
      input.hideInviteAttribution === undefined ||
      (input.hideInviteAttribution !== previousAttributionChoice &&
        (input.hideInviteAttribution || previousAttributionChoice) &&
        !(await canRemoveBookingInviteAttribution(userId)))
    ) {
      if (previousAttributionChoice !== undefined) {
        fields.hideInviteAttribution = previousAttributionChoice;
      } else {
        delete fields.hideInviteAttribution;
      }
    }
    if (access === "blocked" && input.meetingTypes) {
      const previousTypes = existing
        ? (mapPutInputToRecordFields(
            { ...input, meetingTypes: undefined },
            existing,
          ).meetingTypes ?? [])
        : [];
      const primary = fields.meetingTypes?.[0];
      if (primary) {
        fields.meetingTypes = [
          { ...primary, id: previousTypes[0]?.id ?? primary.id },
          ...previousTypes.slice(1),
        ];
      }
    }
    let bookingSlug = existing?.bookingSlug;
    let slugSource: SlugSource = "allocated";

    if (input.slug !== undefined) {
      if (input.slug !== existing?.bookingSlug) {
        const taken = await bookingPageRepository.isSlugTakenByOther(
          input.slug,
          userId,
          await claimantEmailHash(userId),
        );
        if (taken) {
          throw bookingError("SLUG_TAKEN", "That address is already taken");
        }
      }
      bookingSlug = input.slug;
      slugSource = "requested";
    } else if (input.enabled && !bookingSlug) {
      bookingSlug = await suggestSlugForUser(userId);
      slugSource = "allocated";
    }

    for (
      let attempt = 0;
      attempt < SLUG_ALLOCATION_MAX_ATTEMPTS;
      attempt += 1
    ) {
      try {
        const saved = await bookingPageRepository.upsertByUserId(userId, {
          ...fields,
          optedOutBlockingCalendarIds,
          ...(bookingSlug ? { bookingSlug } : {}),
          ...nextPreviousSlugs(existing, bookingSlug),
        });

        return toAdminResult(
          userId,
          await reconcileBookingPageBlockingCalendars(saved, eligible),
        );
      } catch (error) {
        if (!isDuplicateKeyError(error)) {
          throw error;
        }
        if (slugSource === "requested") {
          throw bookingError("SLUG_TAKEN", "That address is already taken");
        }
        bookingSlug = await suggestSlugForUser(userId);
      }
    }

    throw bookingError(
      "INVALID_INPUT",
      "Could not persist meeting page due to slug collision",
    );
  }

  /**
   * Mint a link that books once, even while the page is off. Needs a saved
   * address; the raw token only ever lives in the returned URL.
   */
  async createOneTimeLink(
    userId: ObjectId,
    rawInput: unknown = {},
  ): Promise<CreateBookingOneTimeLinkResponse> {
    const input = CreateBookingOneTimeLinkInputSchema.safeParse(rawInput ?? {});
    if (!input.success) {
      throw bookingError("INVALID_INPUT", "Those times can't be offered");
    }
    if ((await resolveMeetAccess(userId)) !== "full") {
      throw bookingError(
        "BILLING_REQUIRED",
        "One-time links require the full Compass plan",
      );
    }
    const page = await bookingPageRepository.findByUserId(userId);
    if (!page?.bookingSlug) {
      throw bookingError("PAGE_NOT_FOUND", "Save a meeting page address first");
    }
    const token = generateCancelToken();
    const windows = input.data.windows
      ? mergeOfferedWindows(input.data.windows).map((window) => ({
          start: new Date(window.start),
          end: new Date(window.end),
        }))
      : undefined;
    await bookingPageRepository.addOneTimeLink(
      userId,
      hashCancelToken(token),
      windows,
    );
    const url = new URL(buildBookingUrl(page.bookingSlug));
    url.searchParams.set("once", token);
    const firstStart = windows?.[0]?.start;
    if (firstStart) {
      // Open on the first offered day so the guest lands on the picked times.
      const firstDay = dayjs(firstStart).tz(page.timeZone);
      url.searchParams.set("month", firstDay.format("YYYY-MM"));
      url.searchParams.set("date", firstDay.format("YYYY-MM-DD"));
    }
    return CreateBookingOneTimeLinkResponseSchema.parse({ url: url.href });
  }

  async claimNewMeetings(
    userId: ObjectId,
  ): Promise<BookingNewMeetingsClaimResponse> {
    const page = await bookingPageRepository.findByUserId(userId);
    if (!page?.enabled) {
      return emptyNewMeetingsClaim();
    }

    const cursor = {
      lastGuestActionAt: page.hostNoticedAt ?? page.createdAt,
      reservationId: page.hostNoticedReservationId,
    };
    const summary =
      await bookingReservationRepository.summarizeGuestActionsSince(
        page._id,
        cursor,
      );
    if (summary.count === 0 || !summary.latest) {
      return emptyNewMeetingsClaim();
    }

    const stamped = await bookingPageRepository.stampHostNoticedAt(
      userId,
      {
        at: page.hostNoticedAt,
        reservationId: page.hostNoticedReservationId,
      },
      {
        at: summary.latest.lastGuestActionAt ?? summary.latest.createdAt,
        reservationId: summary.latest._id,
      },
    );
    if (!stamped) {
      return emptyNewMeetingsClaim();
    }

    const kind = summary.latest.lastGuestAction ?? "booked";
    return BookingNewMeetingsClaimResponseSchema.parse({
      count: summary.count,
      latest: {
        id: summary.latest._id.toString(),
        guestName: summary.latest.guestName,
        slotStart: summary.latest.slotStart.toISOString(),
        slotEnd: summary.latest.slotEnd.toISOString(),
        kind,
        ...(summary.latest.previousSlotStart
          ? {
              previousSlotStart: summary.latest.previousSlotStart.toISOString(),
            }
          : {}),
      },
    });
  }
}

export default new BookingPageService();
