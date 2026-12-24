export const BOOKING_RESERVED_SLUGS = [
  "week",
  "day",
  "life",
  "auth",
  "api",
  "cleanup",
  "book",
  "meet",
  "cancel",
  "reschedule",
  "confirmed",
  "p",
  "settings",
  "admin",
  "login",
  "logout",
  "signup",
  "invite",
  "calendar",
] as const;

export type BookingReservedSlug = (typeof BOOKING_RESERVED_SLUGS)[number];
