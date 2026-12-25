export const PUBLIC_BOOKING_GUEST_HORIZON_EMPTY = (horizonDays: number) =>
  `No open times in the next ${horizonDays} days. Check back later.`;

export const PUBLIC_BOOKING_OWNER_NO_WEEKLY_HOURS =
  "No booking hours set. Press E to edit.";

export const PUBLIC_BOOKING_OWNER_HORIZON_EMPTY = (horizonDays: number) =>
  `No open times in the next ${horizonDays} days. Adjust weekly hours or blocking calendars. Press E to edit.`;

/** A shared-times link whose offered times can no longer be booked. */
export const PUBLIC_BOOKING_GUEST_OFFERED_EMPTY = (hostName: string) =>
  `These times are no longer open. Ask ${hostName} for new ones.`;

export const PUBLIC_BOOKING_OWNER_OFFERED_EMPTY =
  "None of the times you offered can be booked now. They've passed or overlap an event on a calendar that blocks bookings.";
