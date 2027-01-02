import { type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import { Collections } from "@backend/common/constants/collections";
import mongoService from "@backend/common/services/mongo.service";

const logger = Logger("app:booking.release-orphaned-addresses");

/**
 * Accounts deleted before deletion freed the meeting page left it holding a
 * live address. Take those pages off the web and free their addresses right
 * away: the old owner's email is gone, so a hold would lock them out too.
 * Bookings on the page stay untouched. Safe to run on every start: once
 * freed, a page no longer matches.
 */
export async function releaseOrphanedBookingAddresses(): Promise<number> {
  const orphans = await mongoService.bookingPage
    .aggregate<{ _id: ObjectId; bookingSlug?: string }>([
      {
        $match: {
          $or: [
            { bookingSlug: { $exists: true } },
            { previousSlugs: { $exists: true } },
          ],
        },
      },
      {
        $lookup: {
          from: Collections.USER,
          localField: "userId",
          foreignField: "_id",
          as: "owner",
          pipeline: [{ $project: { _id: 1 } }],
        },
      },
      { $match: { owner: { $size: 0 } } },
      { $project: { _id: 1, bookingSlug: 1 } },
    ])
    .toArray();

  let released = 0;
  for (const orphan of orphans) {
    const result = await mongoService.bookingPage.updateOne(
      { _id: orphan._id },
      {
        $set: { enabled: false, updatedAt: new Date() },
        $unset: { bookingSlug: "", previousSlugs: "", oneTimeLinks: "" },
      },
    );
    released += result.modifiedCount;
    logger.info("Freed a deleted account's meeting address", {
      pageId: orphan._id.toHexString(),
      slug: orphan.bookingSlug,
    });
  }
  return released;
}
