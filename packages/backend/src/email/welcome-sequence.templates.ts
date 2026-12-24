import {
  type WelcomeStepKey,
  welcomeStepValue,
} from "@backend/email/welcome-sequence";
import { getWelcomeEmailContent } from "@backend/email/welcome-sequence.content";

/** Resend published template alias per welcome drip step. */
export const WELCOME_STEP_TEMPLATE_ALIAS: Record<WelcomeStepKey, string> = {
  "cmd-k": "04-cmdk",
  "shortcut-list": "14-",
  "jump-around": "24-jump-around",
  "adjusting-times": "34-adjusting-times",
  roundup: "44-roundup",
  "weekly-review": "54-weekly-review",
  "trial-ending": "compass-trial-ending",
  "trial-ending-cardless": "compass-trial-ending-cardless",
  "meet-share": "compass-meet-share",
  "meet-turn-on": "compass-meet-turn-on",
  "meet-no-bookings": "compass-meet-no-bookings",
  "meet-check-in": "compass-meet-check-in",
};

export function getWelcomeStepTemplateAlias(
  stepKey: string,
): string | undefined {
  return welcomeStepValue(WELCOME_STEP_TEMPLATE_ALIAS, stepKey);
}

/**
 * Steps whose Resend template ends with a referral P.S. linking to the invite
 * link in Settings > Billing. Only these templates declare `REFERRAL_URL`.
 */
const REFERRAL_PS_STEPS = new Set<string>(["weekly-review"]);

export function buildWelcomeResendTemplateVariables(input: {
  ctaUrl: string;
  unsubscribeUrl: string;
  firstName?: string;
  /** Settings > Billing, where the invite link lives. */
  referralUrl?: string;
}): Record<string, string> {
  const variables: Record<string, string> = {
    CTA_URL: input.ctaUrl,
    CTA_LABEL: ctaLabelFromUrl(input.ctaUrl),
    UNSUBSCRIBE_URL: input.unsubscribeUrl,
  };
  if (input.referralUrl) {
    variables["REFERRAL_URL"] = input.referralUrl;
  }
  const trimmedFirstName = input.firstName?.trim();
  if (trimmedFirstName) {
    variables["USER_FIRST_NAME"] = trimmedFirstName;
  }
  return variables;
}

/** Base CTA href before UTM params. Same destinations as the preview content. */
export function getWelcomeStepCtaBaseHref(stepKey: string): string | undefined {
  return getWelcomeEmailContent(stepKey)?.cta.href;
}

/** Visible CTA link text: the bare host (utm params stay in CTA_URL only). */
export function ctaLabelFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "compasscalendar.com";
  }
}

export function hasReferralPostscript(stepKey: string): boolean {
  return REFERRAL_PS_STEPS.has(stepKey);
}
