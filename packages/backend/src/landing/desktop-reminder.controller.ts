import { type Request, type Response } from "express";
import { z } from "zod/v4";
import { Status } from "@core/errors/status.codes";
import { Logger } from "@core/logger/winston.logger";
import { emailListIncludes } from "@core/util/email.util";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { isEmailSequenceStopped } from "@backend/email/email-unsubscribe";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import { isReservedTestRecipient } from "@backend/email/providers/reserved-recipient";
import { renderDesktopReminderEmail } from "@backend/landing/desktop-reminder.email";
import { addKitSubscriber } from "@backend/landing/kit.client";
import { subscribeToResendUpdates } from "@backend/landing/resend-updates.client";
import { createHash } from "node:crypto";

const logger = Logger("app:landing.desktop-reminder");

const BodySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  updates: z.boolean().default(false),
});

// One reminder per address per UTC day, however often the form is submitted.
const idempotencyKey = (email: string): string => {
  const day = new Date().toISOString().slice(0, 10);
  const digest = createHash("sha256").update(`${email}:${day}`).digest("hex");
  return `desktop-reminder-${digest.slice(0, 32)}`;
};

/** Send the requested link independently of the optional updates signup. */
export async function requestDesktopReminder(
  req: Request,
  res: Response,
): Promise<void> {
  const parsed = BodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(Status.BAD_REQUEST).json({ error: "invalid_email" });
    return;
  }
  const { email, updates } = parsed.data;
  // A reserved domain can only bounce, so treat it like a malformed address.
  if (isReservedTestRecipient(email)) {
    res.status(Status.BAD_REQUEST).json({ error: "invalid_email" });
    return;
  }
  const allowlist = CONFIG.EMAIL_ALLOWLIST;
  if (
    CONFIG.EMAIL_PROVIDER !== "resend" ||
    (allowlist.length > 0 && !emailListIncludes(allowlist, email))
  ) {
    res.status(Status.SERVICE_UNAVAILABLE).json({ error: "send_unavailable" });
    return;
  }

  try {
    const provider = buildEmailProvider(CONFIG);
    await provider.send({
      idempotencyKey: idempotencyKey(email),
      to: email,
      headers: {},
      ...renderDesktopReminderEmail(CONFIG.FRONTEND_URL),
    });
  } catch (error) {
    logger.error("Desktop reminder failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
    res.status(Status.BAD_GATEWAY).json({ error: "send_failed" });
    return;
  }

  let updatesSubscribed = false;
  if (updates) {
    try {
      const {
        KIT_API_KEY: kitApiKey,
        RESEND_UPDATES_API_KEY: resendApiKey,
        RESEND_UPDATES_SEGMENT_ID: segmentId,
      } = CONFIG;
      if (resendApiKey || segmentId) {
        if (!kitApiKey || !resendApiKey || !segmentId) {
          throw new Error("Incomplete Resend updates configuration");
        }
        const user = await mongoService.user.findOne(
          { email },
          { projection: { _id: 0, emailPreferences: 1 } },
        );
        if (!isEmailSequenceStopped(user?.emailPreferences)) {
          updatesSubscribed = await subscribeToResendUpdates(email, {
            kitApiKey,
            resendApiKey,
            segmentId,
          });
        }
      } else if (kitApiKey) {
        await addKitSubscriber(email, kitApiKey);
        updatesSubscribed = true;
      }
    } catch (error) {
      logger.error("Desktop reminder updates opt-in failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }
  res.status(Status.OK).json({ ok: true, updatesSubscribed });
}
