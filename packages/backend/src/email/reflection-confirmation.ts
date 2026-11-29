import { type WithId } from "mongodb";
import { type Schema_User } from "@core/types/user.types";
import dayjs from "@core/util/date/dayjs";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import { emailSendRepository } from "@backend/email/email-send.repository";
import { nextReflectionSend } from "@backend/email/reflection-schedule";
import {
  reflectionSettingsHref,
  type WelcomeEmailContentEntry,
} from "@backend/email/welcome-sequence.content";

export const REFLECTION_CONFIRMATION_STEP = "confirmation";

/**
 * One confirmation per account, ever: the id makes repeat opt-ins a no-op.
 * Returns whether this call queued it, so the app can say to check the inbox.
 */
export async function enqueueReflectionConfirmation(
  user: WithId<Schema_User>,
  now = new Date(),
): Promise<boolean> {
  const _id = `reflection-confirmation:${user._id.toHexString()}`;
  if (await mongoService.emailSend.findOne({ _id }, { projection: { _id: 1 } }))
    return false;
  await emailSendRepository.insertMany([
    {
      _id,
      userId: user._id,
      sequence: "reflection",
      stepKey: REFLECTION_CONFIRMATION_STEP,
      sendAt: now,
      nextAttemptAt: now,
      status: "queued",
      recipientEmail: user.email,
    },
  ]);
  return true;
}

/** The bare sender address from `Name <address>`, so the copy names what to allow. */
const senderAddress = () =>
  CONFIG.EMAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? CONFIG.EMAIL_FROM;

export function reflectionConfirmationContent(
  timeZone: string,
  now = new Date(),
): WelcomeEmailContentEntry {
  const first = dayjs(nextReflectionSend(now, timeZone, "weekly"))
    .tz(timeZone)
    .format("dddd, MMMM D [at] h:mm A");
  const sender = senderAddress();
  return {
    subject: "You're signed up for weekly reflections",
    paragraphs: [
      `You're signed up! Your first weekly reflection lands ${first} (${timeZone}).`,
      sender
        ? `It'll come from this address (${sender}), so add it to your contacts (or just reply to this email) to keep it out of spam.`
        : "Add this sender to your contacts (or just reply to this email) to keep it out of spam.",
      "You can pause them any time in Settings > Notifications.",
    ],
    cta: {
      label: "Settings > Notifications",
      href: reflectionSettingsHref(),
    },
  };
}
