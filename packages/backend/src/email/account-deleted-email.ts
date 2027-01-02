import { Logger } from "@core/logger/winston.logger";
import { CONFIG } from "@backend/common/constants/config.constants";
import { emailConfirmationDeliveryAllowed } from "@backend/email/email-confirmation";
import { renderPlainEmail } from "@backend/email/email-layout";
import { buildEmailProvider } from "@backend/email/providers/email.client";

const logger = Logger("app:email.account-deleted");

/** The address to tell, read before the account row is gone. */
export type AccountDeletedRecipient = {
  userId: string;
  email: string;
  firstName?: string;
  isSynthetic?: boolean;
};

export function renderAccountDeletedEmail(firstName?: string) {
  return renderPlainEmail({
    subject: "Your Compass account is deleted",
    paragraphs: [
      "Your Compass account and its data are deleted.",
      "Any trial or subscription is canceled. Your connected calendars weren't changed.",
      "Thanks for trying Compass. If you reply, it comes straight to me.",
    ],
    firstName,
  });
}

/**
 * Confirms a finished account deletion. Sent directly rather than through
 * the delivery ledger, whose rows are deleted with the account. Never throws:
 * the deletion already succeeded.
 */
export async function sendAccountDeletedEmail(
  recipient: AccountDeletedRecipient,
): Promise<void> {
  const { userId, email, firstName, isSynthetic } = recipient;
  if (!emailConfirmationDeliveryAllowed(email, isSynthetic)) return;
  try {
    await buildEmailProvider(CONFIG).send({
      idempotencyKey: `account-deleted:${userId}`,
      to: email,
      headers: {},
      ...renderAccountDeletedEmail(firstName),
    });
  } catch (error) {
    logger.error("Account deleted email send failed", {
      userId,
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}
