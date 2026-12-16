import { type Filter } from "mongodb";
import { type Schema_User } from "@core/types/user.types";

/**
 * Anyone can type any address into the password signup form, and bots do, so
 * the welcome emails wait until the address is known to belong to the
 * person: a provider login proves it, a password account confirms it.
 */
export function ownsEmail(
  user: Pick<Schema_User, "emailConfirmedAt" | "google" | "identities">,
): boolean {
  return Boolean(
    user.emailConfirmedAt ||
      user.google?.googleId ||
      (user.identities?.length ?? 0) > 0,
  );
}

/**
 * Mongo filter for accounts that count toward the public signup stat: the
 * query form of `ownsEmail`, which cannot run inside Mongo.
 *
 * Each clause matches the *truthiness* its `ownsEmail` counterpart tests, not
 * mere presence: a stored `google.googleId` of `""` (the `gUser.sub ?? ""`
 * fallback in `refreshGoogleProfile` and `googleSignup`) proves nothing, and
 * `$exists: true` would still have counted it. `email-confirmation.db.test.ts`
 * runs both over the same documents so the two cannot drift apart again.
 */
export function verifiedSignupCountFilter(): Filter<Schema_User> {
  return {
    $or: [
      { emailConfirmedAt: { $type: "date" } },
      { "google.googleId": { $type: "string", $ne: "" } },
      { "identities.0": { $exists: true } },
    ],
  };
}
