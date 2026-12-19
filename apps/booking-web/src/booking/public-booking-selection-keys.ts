import {
  formatBookingDateKey,
  formatBookingMonthKey,
} from "@booking-web/booking/public-booking.format";
import { type PublicBookingSearch } from "@booking-web/booking/public-booking-search";
import dayjs from "@core/util/date/dayjs";

/**
 * The month, day, slot, and timezone a guest is looking at, from the URL and
 * the browser's zone. Plain function so the boot prefetch can build the same
 * first slots request the page will make, without React.
 */
export function resolvePublicBookingSelectionKeys(
  search: PublicBookingSearch,
  browserTimeZone: string,
) {
  const guestTimeZone = search.tz ?? browserTimeZone;
  const selectedSlotStart = search.slot ?? null;
  const slotDateKey = selectedSlotStart
    ? formatBookingDateKey(selectedSlotStart, guestTimeZone)
    : null;
  const monthKey =
    search.month ??
    slotDateKey?.slice(0, 7) ??
    formatBookingMonthKey(dayjs(), guestTimeZone);

  return { guestTimeZone, selectedSlotStart, slotDateKey, monthKey };
}
