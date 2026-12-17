import { type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import {
  ownsEmail,
  verifiedSignupCountFilter,
} from "@core/user/verified-signup.util";
import { emailListIncludes } from "@core/util/email.util";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildUnsubscribeTokenForUser } from "@backend/email/email-unsubscribe";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import { enrollWelcomeSequenceForNewUser } from "@backend/email/welcome-sequence.enrollment";
import { isSyntheticAccount } from "@backend/user/synthetic-account.service";

const logger = Logger("app:email.confirmation");

export { ownsEmail, verifiedSignupCountFilter };

/** Same gates as signup's one-shot confirmation send. */
export function emailConfirmationDeliveryAllowed(
  email: string,
  isSynthetic?: boolean,
): boolean {
  const allowlist = CONFIG.EMAIL_ALLOWLIST;
  if (CONFIG.EMAIL_PROVIDER === undefined) return false;
  if (isSyntheticAccount(email, isSynthetic)) return false;
  if (allowlist.length > 0 && !emailListIncludes(allowlist, email)) {
    return false;
  }
  return true;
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
  if (!emailConfirmationDeliveryAllowed(email)) {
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

export type ResendEmailConfirmationResult =
  | { status: "sent" }
  | { status: "already_confirmed" }
  | { status: "user_not_found" }
  | { status: "delivery_unavailable" };

/** Authenticated resend for the signed-in user's own address. */
export async function resendEmailConfirmationForUser(
  userId: ObjectId,
): Promise<ResendEmailConfirmationResult> {
  const user = await mongoService.user.findOne(
    { _id: userId },
    {
      projection: {
        email: 1,
        firstName: 1,
        emailConfirmedAt: 1,
        google: 1,
        identities: 1,
        isSynthetic: 1,
      },
    },
  );
  if (!user?.email) return { status: "user_not_found" };
  if (ownsEmail(user)) return { status: "already_confirmed" };
  if (!emailConfirmationDeliveryAllowed(user.email, user.isSynthetic)) {
    return { status: "delivery_unavailable" };
  }
  await sendEmailConfirmation(userId, user.email, user.firstName);
  return { status: "sent" };
}
