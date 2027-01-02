import { type Schema_User } from "@core/types/user.types";
import { ownsEmail } from "@core/user/verified-signup.util";
import { normalizeEmailOrNull } from "@core/util/email.util";
import { createHash } from "node:crypto";

/**
 * How long a deleted account's meeting addresses stay held. Past guests may
 * still follow an old link, so nobody else can take the address and pose as
 * the host right away. The same person can claim it back sooner.
 */
export const BOOKING_SLUG_RETIREMENT_DAYS = 30;

export const bookingSlugRetiredUntil = (now: Date): Date =>
  new Date(now.getTime() + BOOKING_SLUG_RETIREMENT_DAYS * 24 * 60 * 60_000);

/**
 * Hash of the address that proves who held a retired meeting address. Only
 * an address the person owns counts: anyone can type any address into the
 * password signup form.
 */
export const bookingOwnerEmailHash = (
  user:
    | (Pick<Schema_User, "emailConfirmedAt" | "google" | "identities"> & {
        email?: string | null;
      })
    | null,
): string | undefined => {
  if (!user || !ownsEmail(user)) return undefined;
  const email = normalizeEmailOrNull(user.email);
  if (!email) return undefined;
  return createHash("sha256").update(email, "utf8").digest("hex");
};
