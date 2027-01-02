import { ObjectId } from "mongodb";
import { DEFAULT_WEEKLY_AVAILABILITY } from "@core/types/booking.contracts";
import { UserDriver } from "@backend/__tests__/drivers/user.driver";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { releaseOrphanedBookingAddresses } from "@backend/booking/release-orphaned-booking-addresses";
import mongoService from "@backend/common/services/mongo.service";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";

const page = (userId: ObjectId, bookingSlug: string): BookingPageRecord => {
  const now = new Date();
  return {
    _id: new ObjectId(),
    userId,
    bookingSlug,
    previousSlugs: [`${bookingSlug}-old`],
    enabled: true,
    durationMinutes: 30,
    destinationCalendarId: "000000000000000000000002",
    blockingCalendarIds: ["000000000000000000000002"],
    timeZone: "UTC",
    weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
    minNoticeHours: 4,
    maxHorizonDays: 60,
    createdAt: now,
    updatedAt: now,
  } as BookingPageRecord;
};

describe("releaseOrphanedBookingAddresses", () => {
  beforeAll(async () => {
    await setupTestDb(import.meta.url);
  });
  beforeEach(cleanupCollections);
  afterAll(cleanupTestDb);

  it("frees only pages whose account is gone", async () => {
    const live = await UserDriver.createUser();
    const livePage = page(live._id, "live-host");
    const orphanPage = page(new ObjectId(), "gone-host");
    await mongoService.bookingPage.insertMany([livePage, orphanPage]);

    expect(await releaseOrphanedBookingAddresses()).toBe(1);

    const orphan = await mongoService.bookingPage.findOne({
      _id: orphanPage._id,
    });
    expect(orphan?.bookingSlug).toBeUndefined();
    expect(orphan?.previousSlugs).toBeUndefined();
    expect(orphan?.enabled).toBe(false);
    expect(
      await mongoService.bookingPage.findOne({ _id: livePage._id }),
    ).toEqual(expect.objectContaining({ bookingSlug: "live-host" }));
    expect(await releaseOrphanedBookingAddresses()).toBe(0);
  });
});
