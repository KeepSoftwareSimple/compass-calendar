export const REFERRAL_HEADING = "Give a month, get a month";

export const REFERRAL_PITCH =
  "Know someone who'd like Compass? Share your link. They get their first month free, and you get a free month once they subscribe.";

export const REFERRAL_FRIEND_DISCOUNT_NOTE =
  "A friend invited you, so your first month is free when you subscribe.";

export const REFERRAL_COPIED_TOAST =
  "Invite link copied. Your friend gets their first month free, and you get one once they subscribe.";

export const REFERRAL_COPY_FAILED_TOAST =
  "Couldn't copy your invite link. Find it in Settings > Billing.";

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** "2 friends joined, 1 free month earned", or null before anyone joins. */
export function formatReferralStats(
  signedUp: number,
  rewarded: number,
): string | null {
  if (signedUp === 0) return null;
  const joined = `${plural(signedUp, "friend", "friends")} joined`;
  if (rewarded === 0) return joined;
  return `${joined}, ${plural(rewarded, "free month", "free months")} earned`;
}
