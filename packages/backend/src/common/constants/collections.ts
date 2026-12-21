import { IS_DEV } from "@backend/common/constants/config.constants";

export const Collections = {
  BILLING_EVENT: IS_DEV ? "_dev.billingEvent" : "billingEvent",
  CALENDAR: IS_DEV ? "_dev.calendar" : "calendar",
  EVENT: IS_DEV ? "_dev.event" : "event",
  OAUTH: IS_DEV ? "_dev.oauth" : "oauth",
  PENDING_ACCOUNT_DELETION: IS_DEV
    ? "_dev.pendingAccountDeletion"
    : "pendingAccountDeletion",
  LEGACY_PENDING_SYNC_PRINCIPAL_DELETION: IS_DEV
    ? "_dev.pendingSyncPrincipalDeletion"
    : "pendingSyncPrincipalDeletion",
  BOOKING_PAGE: IS_DEV ? "_dev.bookingPage" : "bookingPage",
  BOOKING_RESERVATION: IS_DEV
    ? "_dev.bookingReservation"
    : "bookingReservation",
  BOOKING_RATE_LIMIT: IS_DEV ? "_dev.bookingRateLimit" : "bookingRateLimit",
  BOOKING_OPERATION: IS_DEV ? "_dev.bookingOperation" : "bookingOperation",
  HOST_GUEST_RSVP_NOTICE_STATE: IS_DEV
    ? "_dev.hostGuestRsvpNoticeState"
    : "hostGuestRsvpNoticeState",
  EMAIL_SEND: IS_DEV ? "_dev.emailSend" : "emailSend",
  EMAIL_EVENT: IS_DEV ? "_dev.emailEvent" : "emailEvent",
  HIDDEN_EVENT: IS_DEV ? "_dev.hiddenEvent" : "hiddenEvent",
  PUBLIC_STAT: IS_DEV ? "_dev.publicStat" : "publicStat",
  USER: IS_DEV ? "_dev.user" : "user",
  ZOOM_CONNECTION: IS_DEV ? "_dev.zoomConnection" : "zoomConnection",
};
