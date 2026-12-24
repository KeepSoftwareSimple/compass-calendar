import {
  BOOKING_RESERVED_SLUGS,
  type BookingReservedSlug,
} from "@core/booking/booking-reserved-slugs";
import { nauticalSlugFromSeed } from "@core/booking/nautical-slug";

/** Fresh word pairs to try before a taken fun name gets a number. */
const NAUTICAL_SLUG_RETRIES = 8;

const slugifyBookingCandidate = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * A host's default meeting address: their name, else their email's
 * local-part, else a fun nautical name like `wandering-ahab` picked from
 * the user id. Never returns a reserved or taken slug.
 */
export const allocateBookingSlug = (
  name: string,
  emailLocalPart: string,
  userIdSuffix: string,
  taken: ReadonlySet<string>,
): string => {
  const isUnavailable = (slug: string): boolean =>
    BOOKING_RESERVED_SLUGS.includes(slug as BookingReservedSlug) ||
    taken.has(slug);

  let candidate = slugifyBookingCandidate(name);

  if (candidate.length < 3) {
    candidate = slugifyBookingCandidate(emailLocalPart);
  }

  if (candidate.length < 3) {
    candidate = nauticalSlugFromSeed(userIdSuffix);
    for (
      let retry = 1;
      retry <= NAUTICAL_SLUG_RETRIES && isUnavailable(candidate);
      retry += 1
    ) {
      candidate = nauticalSlugFromSeed(`${userIdSuffix}:${retry}`);
    }
  }

  candidate = candidate.slice(0, 32);

  if (!isUnavailable(candidate)) {
    return candidate;
  }

  const separator = candidate.includes("-") ? "-" : "";
  for (let suffix = 2; ; suffix += 1) {
    const suffixText = `${separator}${suffix}`;
    const baseMaxLength = Math.max(0, 32 - suffixText.length);
    const nextCandidate = `${candidate.slice(0, baseMaxLength)}${suffixText}`;
    if (!isUnavailable(nextCandidate)) {
      return nextCandidate;
    }
  }
};
