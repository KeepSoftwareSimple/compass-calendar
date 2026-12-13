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
  if (campaign === "bujo") {
    return "/week?auth=signup&from=bujo&utm_source=landing&utm_campaign=bujo";
  }
  return `/week?auth=signup&utm_source=landing&utm_campaign=${campaign}`;
}
