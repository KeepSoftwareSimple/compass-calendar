import { ROOT_ROUTES } from "@web/common/constants/routes";

export type MarketingChromeCampaign =
  | "homepage"
  | "meet"
  | "calendar_product"
  | "for"
  | "bujo"
  | "about";

export function marketingLoginHref(campaign: MarketingChromeCampaign): string {
  // Meet visitors log in to the Meet app, not the calendar.
  const path = campaign === "meet" ? ROOT_ROUTES.MEETINGS : ROOT_ROUTES.WEEK;
  return `${path}?auth=login&utm_source=landing&utm_campaign=${campaign}`;
}
