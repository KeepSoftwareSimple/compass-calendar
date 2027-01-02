import mongoService from "@backend/common/services/mongo.service";

export async function ensureBookingIndexes(): Promise<void> {
  await mongoService.bookingPage.createIndex(
    { userId: 1 },
    { name: "booking_page_user_id_unique", unique: true },
  );
  await mongoService.bookingPage.createIndex(
    { bookingSlug: 1 },
    {
      name: "booking_page_slug_unique",
      unique: true,
      sparse: true,
    },
  );
  await mongoService.bookingPage.createIndex(
    { previousSlugs: 1 },
    { name: "booking_page_previous_slugs" },
  );
  await mongoService.bookingPage.createIndex(
    { retiredSlugs: 1 },
    { name: "booking_page_retired_slugs", sparse: true },
  );

  await mongoService.bookingReservation.createIndex(
    { pageId: 1, slotStart: 1 },
    {
      name: "booking_reservation_page_slot_confirmed_unique",
      unique: true,
      partialFilterExpression: { status: "confirmed" },
    },
  );
  // Windowed confirmed scans (`status` + `slotStart` range) can use this
  // compound or the unique sibling above. The unique index is partial on
  // `status: "confirmed"`: Atlas will not consider it unless the query
  // states that predicate. Always include `status: "confirmed"`.
  await mongoService.bookingReservation.createIndex(
    { pageId: 1, status: 1, slotStart: 1 },
    { name: "booking_reservation_page_status_slot" },
  );
  await mongoService.bookingReservation.createIndex(
    { pageId: 1, status: 1, createdAt: 1, _id: 1 },
    { name: "booking_reservation_page_status_created" },
  );
  await mongoService.bookingReservation.createIndex(
    { pageId: 1, lastGuestActionAt: 1, _id: 1 },
    { name: "booking_reservation_page_guest_action" },
  );
  await mongoService.bookingReservation.createIndex(
    { calendarEventId: 1 },
    {
      name: "booking_reservation_calendar_event_id",
      sparse: true,
    },
  );
  await mongoService.bookingRateLimit.createIndex(
    { expiresAt: 1 },
    { name: "booking_rate_limit_expires", expireAfterSeconds: 0 },
  );

  await mongoService.bookingOperation.createIndex(
    { pageId: 1, slotStart: 1, guestEmail: 1 },
    {
      name: "booking_operation_create_intent_unique",
      unique: true,
      partialFilterExpression: {
        kind: "create",
        status: { $in: ["pending", "submitted", "compensating", "failed"] },
      },
    },
  );
  await mongoService.bookingOperation.createIndex(
    { reservationId: 1, kind: 1 },
    {
      name: "booking_operation_create_cancel_unique",
      unique: true,
      partialFilterExpression: { kind: { $in: ["create", "cancel"] } },
    },
  );
  const operationIndexes = await mongoService.bookingOperation.indexes();
  if (
    operationIndexes.some(
      (index) => index.name === "booking_operation_reservation_kind_unique",
    )
  ) {
    await mongoService.bookingOperation.dropIndex(
      "booking_operation_reservation_kind_unique",
    );
  }
  if (
    operationIndexes.some(
      (index) => index.name === "booking_operation_reservation_inflight_unique",
    )
  ) {
    await mongoService.bookingOperation.dropIndex(
      "booking_operation_reservation_inflight_unique",
    );
  }
  await mongoService.bookingOperation.createIndex(
    { reservationId: 1 },
    {
      name: "booking_operation_reservation_inflight_unique",
      unique: true,
      partialFilterExpression: {
        kind: { $in: ["reschedule", "cancel", "edit"] },
        status: { $in: ["pending", "submitted", "compensating"] },
      },
    },
  );
  await mongoService.bookingOperation.createIndex(
    { pageId: 1, slotStart: 1, slotEnd: 1 },
    {
      name: "booking_operation_overlap_scan",
      partialFilterExpression: {
        kind: { $in: ["create", "reschedule"] },
        status: {
          $in: ["pending", "submitted", "compensating", "failed"],
        },
      },
    },
  );
  await mongoService.bookingOperation.createIndex(
    { eventId: 1 },
    {
      name: "booking_operation_event_id_unique",
      unique: true,
      partialFilterExpression: {
        kind: "create",
        eventId: { $type: "string" },
      },
    },
  );
  await mongoService.bookingOperation.createIndex(
    { status: 1, nextAttemptAt: 1 },
    {
      name: "booking_operation_recovery",
      partialFilterExpression: {
        status: { $in: ["pending", "submitted", "compensating"] },
      },
    },
  );

  await mongoService.bookingOperation.createIndex(
    { "payment.statusTokenHash": 1 },
    { name: "booking_payment_token_unique", unique: true, sparse: true },
  );
  await mongoService.bookingOperation.createIndex(
    { status: 1, nextAttemptAt: 1, pageId: 1, slotStart: 1 },
    {
      name: "booking_payment_recovery",
      partialFilterExpression: { payment: { $exists: true } },
    },
  );

  await mongoService.bookingOperation.createIndex(
    { pageId: 1, slotStart: 1, slotEnd: 1 },
    {
      name: "booking_payment_hold_overlap",
      partialFilterExpression: { kind: "create", status: "awaiting_payment" },
    },
  );

  await mongoService.hostGuestRsvpNoticeState.createIndex(
    { userId: 1 },
    { name: "host_guest_rsvp_notice_user_id_unique", unique: true },
  );
}
