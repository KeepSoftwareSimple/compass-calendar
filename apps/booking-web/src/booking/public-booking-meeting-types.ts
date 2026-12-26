import {
  type BookingMeetingType,
  type BookingMeetingTypes,
  findPublicMeetingType,
  type PublicBookingPage,
  resolveBookingMeetingTypes,
} from "@core/types/booking.contracts";

export interface PublicMeetingTypeSelection {
  types: BookingMeetingTypes;
  /** Types the picker shows: the visible ones, or only a hidden linked type. */
  listed: readonly BookingMeetingType[];
  selected: BookingMeetingType;
  /**
   * The id to send to the server, or undefined for type #1. Type #1 is what
   * the server picks without an id, so a one-type page sends what it always
   * sent.
   */
  requestTypeId: string | undefined;
}

/**
 * Omit the default type from query and slot-request ids. The server already
 * picks it when the id is missing, so one-type pages and default picks keep
 * the short URL they always used.
 */
export function optionalMeetingTypeId(
  types: BookingMeetingTypes,
  id: string,
): string | undefined {
  return id === findPublicMeetingType(types, undefined)?.id ? undefined : id;
}

/** A missing type means the first visible type; a stale link is unavailable. */
export function selectPublicMeetingType(
  page: Pick<
    PublicBookingPage,
    "durationMinutes" | "meetingTypes" | "paidBookingsPaused"
  >,
  typeParam: string | undefined,
  allowFreeFallback = true,
): PublicMeetingTypeSelection | null {
  const types = resolveBookingMeetingTypes(page);
  const available = page.paidBookingsPaused
    ? types.filter((type) => !type.paymentPrice && !type.hidden)
    : types.filter((type) => !type.hidden);
  const selected =
    page.paidBookingsPaused &&
    allowFreeFallback &&
    typeParam === undefined &&
    available.length
      ? available[0]
      : findPublicMeetingType(types, typeParam);
  if (!selected) return null;
  return {
    types,
    listed:
      selected.hidden && !(page.paidBookingsPaused && selected.paymentPrice)
        ? [selected]
        : available,
    selected,
    requestTypeId: typeParam ?? optionalMeetingTypeId(types, selected.id),
  };
}
