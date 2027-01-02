import { type ClientSession, type ObjectId } from "mongodb";
import { type BookingBranding } from "@core/types/booking-branding.contracts";
import {
  type BookingPageRecord,
  BookingPageRecordSchema,
} from "@backend/booking/booking-page.record";
import mongoService from "@backend/common/services/mongo.service";

class BookingPageRepository {
  async findByUserId(userId: ObjectId): Promise<BookingPageRecord | null> {
    const record = await mongoService.bookingPage.findOne({ userId });
    if (!record) return null;
    return BookingPageRecordSchema.parse(record);
  }

  async findById(id: ObjectId): Promise<BookingPageRecord | null> {
    const record = await mongoService.bookingPage.findOne({ _id: id });
    if (!record) return null;
    return BookingPageRecordSchema.parse(record);
  }

  /** Resolves a current address first, then one the host used before. */
  async findBySlug(slug: string): Promise<BookingPageRecord | null> {
    const record =
      (await mongoService.bookingPage.findOne({ bookingSlug: slug })) ??
      (await mongoService.bookingPage.findOne({ previousSlugs: slug }));
    if (!record) return null;
    return BookingPageRecordSchema.parse(record);
  }

  async linkStripeMerchant(userId: ObjectId, accountId: string): Promise<void> {
    await mongoService.bookingPage.updateOne(
      { userId, stripeMerchantId: { $exists: false } },
      { $set: { stripeMerchantId: accountId, updatedAt: new Date() } },
    );
  }

  async listTakenSlugs(): Promise<Set<string>> {
    const rows = await mongoService.bookingPage
      .find({
        $or: [
          { bookingSlug: { $exists: true } },
          { previousSlugs: { $exists: true } },
          {
            retiredSlugs: { $exists: true },
            retiredUntil: { $gt: new Date() },
          },
        ],
      })
      .project({
        bookingSlug: 1,
        previousSlugs: 1,
        retiredSlugs: 1,
        retiredUntil: 1,
      })
      .toArray();
    const now = Date.now();
    return new Set(
      rows
        .flatMap((row) => [
          row["bookingSlug"],
          ...(row["previousSlugs"] ?? []),
          ...(row["retiredUntil"] instanceof Date &&
          row["retiredUntil"].getTime() > now
            ? (row["retiredSlugs"] ?? [])
            : []),
        ])
        .filter((slug): slug is string => typeof slug === "string"),
    );
  }

  /**
   * Exact indexed existence check, including previous and unpublished slugs
   * and a deleted account's addresses while they are still held. A claimant
   * whose verified email matches the deleted account's can take those back.
   */
  async isSlugTaken(
    slug: string,
    exceptUserId?: ObjectId,
    claimantEmailHash?: string,
  ): Promise<boolean> {
    const record = await mongoService.bookingPage.findOne(
      {
        ...(exceptUserId === undefined
          ? {}
          : { userId: { $ne: exceptUserId } }),
        $or: [
          { bookingSlug: slug },
          { previousSlugs: slug },
          {
            retiredSlugs: slug,
            retiredUntil: { $gt: new Date() },
            ...(claimantEmailHash
              ? { retiredOwnerEmailHash: { $ne: claimantEmailHash } }
              : {}),
          },
        ],
      },
      { projection: { _id: 1 } },
    );
    return record !== null;
  }

  async isSlugTakenByOther(
    slug: string,
    userId: ObjectId,
    claimantEmailHash?: string,
  ): Promise<boolean> {
    return this.isSlugTaken(slug, userId, claimantEmailHash);
  }

  /**
   * Take a deleted account's page off the web. Its addresses stop resolving
   * at once, so guests get "not found", and stay held for a while. The page
   * record itself stays so bookings already in progress, refunds included,
   * can still settle against it.
   */
  async retireForDeletedUser(
    userId: ObjectId,
    ownerEmailHash: string | undefined,
    retiredUntil: Date,
    session?: ClientSession,
  ): Promise<number> {
    const page = await mongoService.bookingPage.findOne(
      { userId },
      { projection: { bookingSlug: 1, previousSlugs: 1 }, session },
    );
    if (!page) return 0;
    const slugs = [
      ...new Set(
        [page.bookingSlug, ...(page.previousSlugs ?? [])].filter(
          (slug): slug is string => typeof slug === "string",
        ),
      ),
    ];
    const result = await mongoService.bookingPage.updateOne(
      { _id: page._id },
      {
        $set: {
          enabled: false,
          retiredSlugs: slugs,
          retiredUntil,
          updatedAt: new Date(),
          ...(ownerEmailHash ? { retiredOwnerEmailHash: ownerEmailHash } : {}),
        },
        $unset: { bookingSlug: "", previousSlugs: "", oneTimeLinks: "" },
      },
      { session },
    );
    return result.modifiedCount;
  }

  async upsertByUserId(
    userId: ObjectId,
    fields: Omit<
      BookingPageRecord,
      "_id" | "userId" | "createdAt" | "updatedAt"
    > & { bookingSlug?: string },
  ): Promise<BookingPageRecord> {
    const now = new Date();
    const result = await mongoService.bookingPage.findOneAndUpdate(
      { userId },
      {
        $set: {
          ...fields,
          updatedAt: now,
        },
        $setOnInsert: {
          _id: mongoService.objectId(),
          userId,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!result) {
      throw new Error("Failed to upsert booking page");
    }

    return BookingPageRecordSchema.parse(result);
  }

  async addBlockingCalendarIds(
    userId: ObjectId,
    calendarIds: readonly BookingPageRecord["blockingCalendarIds"][number][],
  ): Promise<BookingPageRecord | null> {
    if (calendarIds.length === 0) {
      return this.findByUserId(userId);
    }
    const result = await mongoService.bookingPage.findOneAndUpdate(
      { userId },
      {
        $addToSet: { blockingCalendarIds: { $each: [...calendarIds] } },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" },
    );
    if (!result) return null;
    return BookingPageRecordSchema.parse(result);
  }

  /**
   * Stamp the notice cursor only when the document still matches the snapshot
   * the caller read, so concurrent claims cannot both report the same rows.
   * The cursor is the last claimed reservation, not wall-clock now: a failed
   * or truncated read must not skip later arrivals.
   */
  async stampHostNoticedAt(
    userId: ObjectId,
    expected: { at?: Date; reservationId?: ObjectId },
    next: { at: Date; reservationId: ObjectId },
  ): Promise<boolean> {
    const filter =
      expected.at === undefined
        ? { userId, hostNoticedAt: { $exists: false } }
        : expected.reservationId
          ? {
              userId,
              hostNoticedAt: expected.at,
              hostNoticedReservationId: expected.reservationId,
            }
          : {
              userId,
              hostNoticedAt: expected.at,
              hostNoticedReservationId: { $exists: false },
            };
    const result = await mongoService.bookingPage.findOneAndUpdate(
      filter,
      {
        $set: {
          hostNoticedAt: next.at,
          hostNoticedReservationId: next.reservationId,
        },
      },
      { returnDocument: "after" },
    );
    return result !== null;
  }

  /** Save the host's color and logo. False when they have no page yet. */
  async setBranding(
    userId: ObjectId,
    branding: BookingBranding,
  ): Promise<boolean> {
    const result = await mongoService.bookingPage.updateOne(
      { userId },
      { $set: { branding, updatedAt: new Date() } },
    );
    return result.matchedCount > 0;
  }

  /** Remember a new one-time link, keeping only the newest few. */
  async addOneTimeLink(
    userId: ObjectId,
    tokenHash: string,
    windows?: readonly { start: Date; end: Date }[],
  ): Promise<void> {
    const link = {
      tokenHash,
      createdAt: new Date(),
      ...(windows?.length ? { windows: [...windows] } : {}),
    };
    await mongoService.bookingPage.updateOne(
      { userId },
      {
        $push: {
          oneTimeLinks: {
            $each: [link],
            $slice: -BOOKING_ONE_TIME_LINKS_KEPT,
          },
        },
      },
    );
  }

  /** Use up an unused one-time link. False when it was already used. */
  async markOneTimeLinkUsed(
    pageId: ObjectId,
    tokenHash: string,
  ): Promise<boolean> {
    const result = await mongoService.bookingPage.updateOne(
      {
        _id: pageId,
        oneTimeLinks: {
          $elemMatch: { tokenHash, usedAt: { $exists: false } },
        },
      },
      { $set: { "oneTimeLinks.$.usedAt": new Date() } },
    );
    return result.modifiedCount === 1;
  }
}

/** Older one-time links fall off once a host has minted this many newer. */
export const BOOKING_ONE_TIME_LINKS_KEPT = 50;

export const bookingPageRepository = new BookingPageRepository();
