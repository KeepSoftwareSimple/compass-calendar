import { ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import { type RevocationEpisodeKey } from "@core/types/sync/revocation-alert.contracts";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { getSyncServiceClient } from "@backend/common/services/sync-service/sync-service.factory";
import { emailSendRepository } from "@backend/email/email-send.repository";

const logger = Logger("app:booking.reconnect-email");

export const reconnectAlertApplies = (
  page: Pick<
    BookingPageRecord,
    "enabled" | "bookingSlug" | "destinationCalendarId" | "blockingCalendarIds"
  > | null,
  calendarIds: readonly string[],
): boolean =>
  Boolean(
    page?.enabled &&
      page.bookingSlug &&
      [page.destinationCalendarId, ...page.blockingCalendarIds].some((id) =>
        calendarIds.includes(id),
      ),
  );

export function reconnectEpisodeUser(
  key: RevocationEpisodeKey,
): ObjectId | null {
  // Personal Compass tenant mapping; never deliver a foreign tenant's episode.
  return String(key.tenantId) === String(key.principalId) &&
    ObjectId.isValid(key.principalId)
    ? new ObjectId(key.principalId)
    : null;
}

export async function enqueueBookingReconnectAlerts(now: Date): Promise<void> {
  const client = getSyncServiceClient();
  const result = await client.pendingRevocations();
  if (!result.ok) return; // Compatible with older Sync during rolling deploy.
  for (const { calendarIds, startedAt, ...key } of result.value.episodes) {
    try {
      const userId = reconnectEpisodeUser(key);
      const page = userId
        ? await bookingPageRepository.findByUserId(userId)
        : null;
      // A later page edit might have enabled the link or added this calendar.
      // Without historical page state we cannot prove relevance at the
      // transition, so conservatively skip those episodes instead of emailing
      // a host who had no live affected link when authorization was lost.
      if (
        userId &&
        page &&
        page.updatedAt.getTime() <= Date.parse(startedAt) &&
        reconnectAlertApplies(page, calendarIds)
      ) {
        // Duplicate ledger inserts are safe across replicas and failures after
        // insert but before acknowledgement. Provider idempotency is row ID.
        await emailSendRepository.insertMany([
          {
            _id: `booking-reconnect:${key.episodeId}`,
            userId,
            sequence: "booking-reconnect",
            stepKey: "authorization-revoked",
            reconnectEpisode: key,
            status: "queued",
            sendAt: now,
            nextAttemptAt: now,
          },
        ]);
      }
      // A nonrelevant transition is consumed rather than replayed when a host
      // later enables a page. A failure to ack leaves the episode pending.
      await client.acknowledgeRevocation(key);
    } catch {
      logger.warn("Could not process a pending booking reconnect alert");
    }
  }
}

export async function bookingReconnectStillRequired(
  key: RevocationEpisodeKey,
): Promise<boolean> {
  const userId = reconnectEpisodeUser(key);
  if (!userId) return false;
  const result = await getSyncServiceClient().revocationStatus(key);
  if (!result.ok) throw new Error("Could not check current revocation episode");
  return (
    result.value.episode !== null &&
    reconnectAlertApplies(
      await bookingPageRepository.findByUserId(userId),
      result.value.episode.calendarIds,
    )
  );
}

export const reconnectEmailContent = () => ({
  subject: "Reconnect your calendar to keep receiving bookings",
  paragraphs: [
    "One of the calendars required for your published Compass Meetings link has lost its authorization. Guests may not be able to book a time until you reconnect it.",
    "Open Meetings settings and follow the reconnect instructions. This does not change your booking link or existing meetings.",
  ],
  cta: {
    label: "Open Meetings settings",
    href: `${CONFIG.FRONTEND_URL.replace(/\/$/, "")}/meetings`,
  },
});

export async function loadReconnectAlertHost(userId: ObjectId) {
  return mongoService.user.findOne(
    { _id: userId },
    {
      projection: {
        email: 1,
        firstName: 1,
        isSynthetic: 1,
        emailPreferences: 1,
      },
    },
  );
}
