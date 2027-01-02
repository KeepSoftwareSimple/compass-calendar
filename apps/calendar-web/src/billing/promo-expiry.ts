// When each time-boxed offer ends. Keep in step with the promotion code's
// expiry in Stripe, so the site stops showing an offer the moment Stripe
// stops taking it, with no deploy.
const PROMO_ENDS_AT: Record<string, number> = {
  // 11:59 PM MT on Jan 2, 2027.
  AHAB30: Date.UTC(2027, 0, 3, 6, 59),
};

export const isPromoExpired = (code: string, now = Date.now()): boolean => {
  const endsAt = PROMO_ENDS_AT[code];
  return endsAt !== undefined && now >= endsAt;
};
