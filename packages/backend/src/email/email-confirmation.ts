import { type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import {
  ownsEmail,
  verifiedSignupCountFilter,
} from "@core/user/verified-signup.util";
import { emailListIncludes } from "@core/util/email.util";
import { startTrialForNewAccount } from "@backend/billing/services/billing.service";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildUnsubscribeTokenForUser } from "@backend/email/email-unsubscribe";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import { isReservedTestRecipient } from "@backend/email/providers/reserved-recipient";
import { enrollWelcomeSequenceForNewUser } from "@backend/email/welcome-sequence.enrollment";
import { isSyntheticAccount } from "@backend/user/synthetic-account.service";
import { randomUUID } from "node:crypto";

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
  // Probe and journey signups (`@compasscaltest.invalid`, Resend test
  // inboxes) would only bounce off the shared sending domain.
  if (CONFIG.EMAIL_PROVIDER === "resend" && isReservedTestRecipient(email)) {
    return false;
  }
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

/**
 * Sends the confirmation email. Signup's one-shot send uses a stable
 * idempotency key per user. Never throws; returns whether the provider
 * accepted the message.
 */
async function deliverEmailConfirmation(
  userId: ObjectId,
  email: string,
  firstName: string | undefined,
  idempotencyKey: string,
  isSynthetic?: boolean,
): Promise<boolean> {
  if (!emailConfirmationDeliveryAllowed(email, isSynthetic)) {
    return false;
  }
  const userIdHex = userId.toHexString();
  const token = buildUnsubscribeTokenForUser(userIdHex);
  if (!token) {
    return false;
  }
  try {
    await buildEmailProvider(CONFIG).send({
      idempotencyKey,
      to: email,
      headers: {},
      ...renderEmailConfirmation(buildEmailConfirmUrl(token), firstName),
    });
    return true;
  } catch (error) {
    logger.error("Email confirmation send failed", {
      userId: userIdHex,
      error: error instanceof Error ? error.name : "unknown",
    });
    return false;
  }
}

/** The one email a new password account gets until it confirms. Never throws. */
export async function sendEmailConfirmation(
  userId: ObjectId,
  email: string,
  firstName?: string,
): Promise<void> {
  await deliverEmailConfirmation(
    userId,
    email,
    firstName,
    `email-confirmation:${userId.toHexString()}`,
  );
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
  // Password accounts start their trial here, the moment they own the address.
  await startTrialForNewAccount(userId, now);
  // The drip counts from confirmation, not signup, so a late click doesn't
  // send every overdue step at once.
  await enrollWelcomeSequenceForNewUser(userId, now, true);
  return "confirmed";
}

export type ResendEmailConfirmationResult =
  | { status: "sent" }
  | { status: "already_confirmed" }
  | { status: "user_not_found" }
  | { status: "delivery_unavailable" }
  | { status: "send_failed" };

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
  // A fresh idempotency key per resend: reusing signup's key would make the
  // provider silently drop a resend within 24h of the signup email while we
  // reported "sent". The route's per-user rate limit bounds duplicates.
  const delivered = await deliverEmailConfirmation(
    userId,
    user.email,
    user.firstName,
    `email-confirmation:${userId.toHexString()}:resend:${randomUUID()}`,
    user.isSynthetic,
  );
  return { status: delivered ? "sent" : "send_failed" };
}
