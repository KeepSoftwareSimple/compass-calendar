import { type ObjectId } from "mongodb";
import { BaseError } from "@core/errors/errors.base";
import {
  type BookingPageStatusReason,
  type BookingPageStatusResponse,
  BookingPageStatusResponseSchema,
  resolveBookingMeetingTypes,
} from "@core/types/booking.contracts";
import {
  CalendarIdSchema,
  DateTimeSchema,
  type EventId,
} from "@core/types/domain-primitives";
import { type BusyAvailabilityResponse } from "@core/types/sync/availability.contracts";
import { ownsEmail } from "@core/user/verified-signup.util";
import { assertBillingAllowsWrites } from "@backend/billing/billing.guard";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import {
  type DestinationCatalog,
  destinationReadinessReason,
  loadDestinationCatalog,
} from "@backend/booking/services/booking-destination-readiness";
import { type CalendarBookingPort } from "@backend/booking/services/calendar-booking.port";
import mongoService from "@backend/common/services/mongo.service";

const isBillingRequiredError = (error: unknown): boolean =>
  error instanceof BaseError && error.code === "BILLING_REQUIRED";

export async function resolveMeetAccess(
  userId: ObjectId,
): Promise<"full" | "free" | "blocked"> {
  try {
    await assertBillingAllowsWrites(userId.toString());
    return "full";
  } catch (error) {
    if (!isBillingRequiredError(error)) throw error;
  }

  const user = await mongoService.user.findOne(
    { _id: userId },
    {
      projection: { emailConfirmedAt: 1, "google.googleId": 1, identities: 1 },
    },
  );
  return user && ownsEmail(user) ? "free" : "blocked";
}

export const hostAllowsGuestWrites = async (
  userId: ObjectId,
): Promise<boolean> => (await resolveMeetAccess(userId)) !== "blocked";

export function meetingTypesForMeetAccess(
  page: Pick<BookingPageRecord, "durationMinutes" | "meetingTypes">,
  access: "full" | "free" | "blocked",
) {
  const types = resolveBookingMeetingTypes(page);
  return access === "full" ? types : types.slice(0, access === "free" ? 1 : 0);
}

export type BookabilityProbe = {
  bookable: boolean;
  billingBlocked: boolean;
  availability: BusyAvailabilityResponse | null;
  destinationReason: BookingPageStatusReason | null;
};

export async function probeBookability(
  page: BookingPageRecord,
  window: { start: Date; end: Date },
  calendarBooking: CalendarBookingPort,
  options: {
    excludeEventIds?: readonly EventId[];
    destinationCatalog?: DestinationCatalog;
  } = {},
): Promise<BookabilityProbe> {
  if (!(await hostAllowsGuestWrites(page.userId))) {
    return {
      bookable: false,
      billingBlocked: true,
      availability: null,
      destinationReason: null,
    };
  }

  const catalog =
    options.destinationCatalog ??
    (await loadDestinationCatalog(page.userId.toString()));
  const destinationReason = destinationReadinessReason(
    page.destinationCalendarId as string,
    catalog,
  );

  if (window.end.getTime() <= window.start.getTime()) {
    return {
      bookable: destinationReason === null,
      billingBlocked: false,
      availability: null,
      destinationReason,
    };
  }

  const availability = await calendarBooking.getAvailability(
    page.userId.toString(),
    {
      calendarIds: page.blockingCalendarIds,
      start: DateTimeSchema.parse(window.start.toISOString()),
      end: DateTimeSchema.parse(window.end.toISOString()),
      ...(options.excludeEventIds
        ? { excludeEventIds: options.excludeEventIds }
        : {}),
    },
  );

  return {
    bookable: destinationReason === null && availability.bookable,
    billingBlocked: false,
    availability,
    destinationReason,
  };
}

export const emptyBookableStatus = (): BookingPageStatusResponse =>
  BookingPageStatusResponseSchema.parse({
    bookable: true,
    reasons: [],
  });

export function mapProbeToStatus(
  probe: BookabilityProbe,
): BookingPageStatusResponse {
  if (probe.billingBlocked) {
    return BookingPageStatusResponseSchema.parse({
      bookable: false,
      reasons: [{ kind: "billing", reason: "BILLING_REQUIRED" }],
    });
  }

  if (probe.bookable) {
    return emptyBookableStatus();
  }

  const reasons: BookingPageStatusResponse["reasons"] = [];
  if (probe.destinationReason) {
    reasons.push(probe.destinationReason);
  }
  for (const issue of probe.availability?.issues ?? []) {
    const calendarId = CalendarIdSchema.safeParse(issue.calendarId);
    reasons.push({
      kind: "calendar",
      reason: issue.reason,
      ...(calendarId.success ? { calendarId: calendarId.data } : {}),
    });
  }

  const seen = new Set<string>();
  for (const connection of probe.availability?.connections ?? []) {
    if (connection.state === "healthy") continue;
    if (seen.has(connection.connectionId)) continue;
    seen.add(connection.connectionId);
    reasons.push({
      kind: "connection",
      reason: connection.state,
      connectionState: connection.state,
    });
  }

  return BookingPageStatusResponseSchema.parse({
    bookable: false,
    reasons,
  });
}
