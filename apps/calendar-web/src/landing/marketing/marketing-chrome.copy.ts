export type MarketingChromeCampaign =
  | "homepage"
  | "meet"
  | "products"
  | "for"
  | "bujo";

export function marketingLoginHref(campaign: MarketingChromeCampaign): string {
  return `/week?auth=login&utm_source=landing&utm_campaign=${campaign}`;
}

export function marketingSignupHref(campaign: MarketingChromeCampaign): string {
  // `from` must be a key of LANDING_CALENDAR_OPEN_EVENTS. Do not import that
  // module here: it cycles through the route tree and collapses root search.
  if (campaign === "bujo") {
    return "/week?auth=signup&from=bujo&utm_source=landing&utm_campaign=bujo";
  }
  return `/week?auth=signup&utm_source=landing&utm_campaign=${campaign}`;
}
