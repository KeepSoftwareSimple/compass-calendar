export type MarketingChromeCampaign =
  | "homepage"
  | "meet"
  | "calendar_product"
  | "products"
  | "for"
  | "bujo";

export function marketingLoginHref(campaign: MarketingChromeCampaign): string {
  return `/week?auth=login&utm_source=landing&utm_campaign=${campaign}`;
}
