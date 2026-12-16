import { type Filter, type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import { type Schema_User } from "@core/types/user.types";
import { emailListIncludes } from "@core/util/email.util";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildUnsubscribeTokenForUser } from "@backend/email/email-unsubscribe";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import { enrollWelcomeSequenceForNewUser } from "@backend/email/welcome-sequence.enrollment";
import { isSyntheticAccount } from "@backend/user/synthetic-account.service";

const logger = Logger("app:email.confirmation");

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

export function buildEmailConfirmUrl(token: string): string {
  // BASEURL is `backend.apiUrl`, which already ends in `/api`.
  return `${CONFIG.BASEURL}/email/confirm?token=${encodeURIComponent(token)}`;
}

export function renderEmailConfirmation(
  confirmUrl: string,
  firstName?: string,
) {
  return renderPlainEmail({
    subject: "Confirm your email for Compass Calendar",
    paragraphs: [
      "Thanks for signing up for Compass. Confirm your email and I'll send you a few short tips for getting around Compass with your keyboard.",
      "If you didn't sign up, ignore this email and you won't hear from us again.",
    ],
    cta: { label: "Confirm your email", href: confirmUrl },
    firstName,
  });
}

/** The one email a new password account gets until it confirms. Never throws. */
export async function sendEmailConfirmation(
  userId: ObjectId,
  email: string,
  firstName?: string,
): Promise<void> {
  const allowlist = CONFIG.EMAIL_ALLOWLIST;
  if (
    CONFIG.EMAIL_PROVIDER === undefined ||
    isSyntheticAccount(email) ||
    (allowlist.length > 0 && !emailListIncludes(allowlist, email))
  ) {
    return;
  }
  const userIdHex = userId.toHexString();
  const token = buildUnsubscribeTokenForUser(userIdHex);
  if (!token) {
    return;
  }
  try {
    await buildEmailProvider(CONFIG).send({
      idempotencyKey: `email-confirmation:${userIdHex}`,
      to: email,
      headers: {},
      ...renderEmailConfirmation(buildEmailConfirmUrl(token), firstName),
    });
  } catch (error) {
    logger.error("Email confirmation send failed", {
      userId: userIdHex,
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}

/** Marks the address confirmed and starts the welcome emails, once. */
export async function confirmEmail(
  userId: ObjectId,
  now = new Date(),
): Promise<"confirmed" | "already_confirmed" | "not_found"> {
  const result = await mongoService.user.updateOne(
    { _id: userId, emailConfirmedAt: { $exists: false } },
    { $set: { emailConfirmedAt: now } },
  );
  if (result.modifiedCount === 0) {
    const exists = await mongoService.user.findOne(
      { _id: userId },
      { projection: { _id: 1 } },
    );
    return exists ? "already_confirmed" : "not_found";
  }
  // The drip counts from confirmation, not signup, so a late click doesn't
  // send every overdue step at once.
  await enrollWelcomeSequenceForNewUser(userId, now, true);
  return "confirmed";
}
