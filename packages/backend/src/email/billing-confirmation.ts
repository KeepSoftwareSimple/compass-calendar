import { type ObjectId, type WithId } from "mongodb";
import { type Schema_User } from "@core/types/user.types";
import dayjs from "@core/util/date/dayjs";
import { CONFIG } from "@backend/common/constants/config.constants";
import { emailSendRepository } from "@backend/email/email-send.repository";

export type BillingConfirmationKind = "subscribed" | "canceled";

export const isBillingConfirmationKind = (
  value: string,
): value is BillingConfirmationKind =>
  value === "subscribed" || value === "canceled";

type BillingSnapshot = Schema_User["billing"];

const PAYING = new Set(["trialing", "active", "past_due"]);

/**
 * Which confirmation a billing write earns, from the row before and after.
 * Only real transitions count, so the webhook and the direct API write that
 * both apply the same change send one email, not two.
 */
export function billingConfirmationFor(
  before: BillingSnapshot,
  after: { status: string; cancelAtPeriodEnd: boolean },
): BillingConfirmationKind | null {
  const wasPaying = PAYING.has(before?.subscriptionStatus ?? "none");
  const isPaying = PAYING.has(after.status);
  if (!wasPaying && isPaying && after.status !== "past_due") {
    return "subscribed";
  }
  if (isPaying && !before?.cancelAtPeriodEnd && after.cancelAtPeriodEnd) {
    return "canceled";
  }
  return null;
}

export async function enqueueBillingConfirmation(
  userId: ObjectId,
  kind: BillingConfirmationKind,
  now = new Date(),
): Promise<void> {
  await emailSendRepository.insertMany([
    {
      _id: `billing-${kind}:${userId.toHexString()}:${now.getTime()}`,
      userId,
      sequence: "billing",
      stepKey: kind,
      sendAt: now,
      nextAttemptAt: now,
      status: "queued",
    },
  ]);
}

/** Skip the send when the user already reversed the change it confirms. */
export function billingConfirmationStillTrue(
  user: WithId<Schema_User>,
  kind: BillingConfirmationKind,
): boolean {
  const billing = user.billing;
  if (!PAYING.has(billing?.subscriptionStatus ?? "none")) return false;
  return kind === "canceled"
    ? billing?.cancelAtPeriodEnd === true
    : billing?.cancelAtPeriodEnd !== true;
}

const formatDate = (date: Date | undefined): string | null =>
  date ? dayjs(date).utc().format("MMMM D, YYYY") : null;

const billingHref = (): string =>
  `${CONFIG.FRONTEND_URL.replace(/\/$/, "")}/?settings=billing`;

const REFERRAL_NOTE =
  "If a friend would like Compass too, your invite link is in Settings > Billing. They get their first month free, and you get a free month once they subscribe.";

const FEEDBACK =
  "Questions or feedback? Just reply to this email. It goes straight to the person who builds Compass, and every reply gets read.";

/** Transactional notice for a host who explicitly activated this trial. */
export function meetPaymentTrialEndingContent(endsAt: Date) {
  return {
    subject: "Your free paid-booking trial is ending",
    paragraphs: [
      `Your paid-booking trial in Compass Meetings ends ${dayjs(endsAt).utc().format("MMMM D, YYYY [at] HH:mm [UTC]")}. You won't be charged automatically.`,
      "Subscribe before then to continue accepting new paid bookings. Otherwise, your paid meeting types pause. Your free meetings, existing bookings and payments are unchanged.",
      "You can also make a meeting free in your Meetings settings, if you prefer. Your saved prices will stay in place until you change them.",
      FEEDBACK,
    ],
    cta: { label: "Keep accepting payments", href: billingHref() },
  };
}

export function billingConfirmationContent(
  kind: BillingConfirmationKind,
  billing: BillingSnapshot,
) {
  if (kind === "subscribed") {
    const trialEnds =
      billing?.subscriptionStatus === "trialing"
        ? formatDate(billing.trialEndsAt)
        : null;
    return {
      subject: "You're subscribed to Compass",
      paragraphs: [
        trialEnds
          ? `Your subscription is set up. Your trial runs until ${trialEnds}, and you won't be charged before then.`
          : "Your subscription is active. Thanks for supporting Compass.",
        "You're in control: you can view invoices, update your card, or cancel any time in Settings > Billing.",
        REFERRAL_NOTE,
        FEEDBACK,
      ],
      cta: { label: "Manage billing", href: billingHref() },
    };
  }
  const isTrial = billing?.subscriptionStatus === "trialing";
  const accessUntil = formatDate(
    isTrial
      ? (billing.trialEndsAt ?? billing.currentPeriodEnd)
      : billing?.currentPeriodEnd,
  );
  return {
    subject: isTrial
      ? "Your Compass trial won't renew"
      : "Your Compass subscription won't renew",
    paragraphs: [
      [
        "Thanks for giving Compass a shot.",
        ...(accessUntil
          ? [`You'll still have access until ${accessUntil}.`]
          : []),
        isTrial
          ? "You won't be charged when your trial ends."
          : "Your subscription is set to end without renewing.",
      ].join(" "),
      "If you're up for sharing, what made you decide to cancel? If Compass was missing something you need from a calendar, I'd love to hear what it was.",
    ],
  };
}
