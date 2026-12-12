import { ObjectId } from "mongodb";
import { DEFAULT_WEEKLY_AVAILABILITY } from "@core/types/booking.contracts";
import {
  cleanupCollections,
  cleanupTestDb,
  setupTestDb,
} from "@backend/__tests__/helpers/mock.db.setup";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { enqueueBookingGuestEmails } from "@backend/email/booking-guest-email";
import { EmailDispatchService } from "@backend/email/email-dispatch.service";
import { emailSendRepository } from "@backend/email/email-send.repository";
import * as emailClient from "@backend/email/providers/email.client";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from "bun:test";

describe("booking guest emails", () => {
  const original = { ...CONFIG };
  const send = mock(async () => ({ messageId: "guest-message" }));
  const hostId = new ObjectId();
  const calendarId = "000000000000000000000002";
  const slotStart = new Date("2026-10-24T17:00:00.000Z");
  const slotEnd = new Date("2026-10-24T17:30:00.000Z");
  const now = new Date("2026-10-20T12:00:00.000Z");

  const page = (): BookingPageRecord =>
    ({
      _id: new ObjectId(),
      userId: hostId,
      bookingSlug: "host-page",
      enabled: true,
      durationMinutes: 30,
      destinationCalendarId: calendarId,
      blockingCalendarIds: [calendarId],
      timeZone: "America/Los_Angeles",
      weeklyAvailability: DEFAULT_WEEKLY_AVAILABILITY,
      minNoticeHours: 4,
      maxHorizonDays: 60,
      guestEmails: true,
      createdAt: now,
      updatedAt: now,
    }) as BookingPageRecord;

  const reservationFor = (
    record: BookingPageRecord,
  ): BookingReservationRecord => ({
    _id: new ObjectId(),
    pageId: record._id,
    slotStart,
    slotEnd,
    guestName: "Alex Rivera",
    guestEmail: "alex@example.com",
    notes: null,
    guestTimeZone: "America/New_York",
    status: "confirmed",
    calendarEventId: null,
    cancelTokenHash: "hash",
    createdAt: now,
    updatedAt: now,
  });

  const seed = async (overrides: Partial<BookingPageRecord> = {}) => {
    const record = { ...page(), ...overrides };
    const reservation = reservationFor(record);
    await mongoService.bookingPage.insertOne(record);
    await mongoService.bookingReservation.insertOne(reservation);
    await enqueueBookingGuestEmails(record, reservation);
    return { record, reservation };
  };

  const rowStatus = async (stepKey: string) =>
    (
      await mongoService.emailSend.findOne({
        sequence: "booking-guest",
        stepKey,
      })
    )?.status;

  beforeAll(() => setupTestDb(import.meta.url));
  afterAll(cleanupTestDb);
  beforeEach(async () => {
    await cleanupCollections();
    send.mockClear();
    setSystemTime(now);
    Object.assign(CONFIG, { EMAIL_PROVIDER: "log", EMAIL_ALLOWLIST: [] });
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    await mongoService.user.insertOne({
      _id: hostId,
      email: "host@example.com",
      firstName: "Sam",
      lastName: "Host",
      name: "Sam Host",
      locale: "en",
    });
  });
  afterEach(() => {
    setSystemTime();
    Object.assign(CONFIG, original);
    mock.restore();
  });

  it("queues nothing when the host left guest emails off", async () => {
    await seed({ guestEmails: false });

    expect(await mongoService.emailSend.countDocuments()).toBe(0);
  });

  it("tells the guest where to meet when the page has a location", async () => {
    await seed({ meetingLocation: "12 Main St" });

    setSystemTime(new Date("2026-10-23T17:00:00.000Z"));
    await new EmailDispatchService().dispatchDue();

    const reminder = send.mock.calls[0]?.[0] as { text?: string };
    expect(reminder.text).toContain("Where: 12 Main St");
  });

  it("reminds the guest a day before and thanks them after", async () => {
    await seed();

    setSystemTime(new Date("2026-10-23T17:00:00.000Z"));
    await new EmailDispatchService().dispatchDue();

    expect(send).toHaveBeenCalledTimes(1);
    const reminder = send.mock.calls[0]?.[0] as {
      to?: string;
      subject?: string;
      text?: string;
    };
    expect(reminder.to).toBe("alex@example.com");
    expect(reminder.subject).toBe("Reminder: meeting with Sam Host");
    expect(reminder.text).toMatch(/^Hey Alex,/);
    expect(reminder.text).toContain("Sat, Oct 24, 1:00 PM");
    expect(reminder.text).toContain("use the links in your calendar invite");
    expect(reminder.text).toMatch(/\n\nCompass Calendar$/);

    setSystemTime(new Date("2026-10-24T18:30:00.000Z"));
    await new EmailDispatchService().dispatchDue();

    expect(send).toHaveBeenCalledTimes(2);
    const followUp = send.mock.calls[1]?.[0] as {
      subject?: string;
      text?: string;
    };
    expect(followUp.subject).toBe("Thanks for meeting with Sam Host");
    expect(followUp.text).toContain("Book another time (");
    expect(followUp.text).toContain("/meet/host-page)");
  });

  it("cancels the emails once the guest cancels", async () => {
    const { reservation } = await seed();
    await mongoService.bookingReservation.updateOne(
      { _id: reservation._id },
      { $set: { status: "cancelled" } },
    );

    setSystemTime(new Date("2026-10-23T17:00:00.000Z"));
    await new EmailDispatchService().dispatchDue();

    expect(send).not.toHaveBeenCalled();
    expect(await rowStatus("reminder")).toBe("canceled");
  });

  it("drops the old reminder after a reschedule and keeps the new one", async () => {
    const { record, reservation } = await seed();
    const moved = {
      ...reservation,
      slotStart: new Date("2026-10-25T17:00:00.000Z"),
      slotEnd: new Date("2026-10-25T17:30:00.000Z"),
    };
    await mongoService.bookingReservation.replaceOne(
      { _id: reservation._id },
      moved,
    );
    await enqueueBookingGuestEmails(record, moved);

    setSystemTime(new Date("2026-10-23T17:00:00.000Z"));
    await new EmailDispatchService().dispatchDue();
    expect(send).not.toHaveBeenCalled();

    setSystemTime(new Date("2026-10-24T17:00:00.000Z"));
    await new EmailDispatchService().dispatchDue();
    expect(send).toHaveBeenCalledTimes(1);
    expect(
      (send.mock.calls[0]?.[0] as { text?: string } | undefined)?.text,
    ).toContain("Sun, Oct 25, 1:00 PM");
  });

  it("keeps guest emails queued when the host unsubscribes", async () => {
    await seed();

    await emailSendRepository.cancelQueuedForUser(hostId);

    expect(await rowStatus("reminder")).toBe("queued");
  });
});
