import { ROOT_ROUTES } from "@web/common/constants/routes";

export type MarketingChromeCampaign =
  | "homepage"
  | "meet"
  | "calendar_product"
  | "for"
  | "bujo"
  | "about";

export function marketingLoginHref(campaign: MarketingChromeCampaign): string {
  // Meet visitors log in to the Meet app, not the calendar. No utm_* here: an
  // internal link would replace the visitor's real campaign in last-touch
  // reports, and `from=` on /week means a guest calendar open.
  const path = campaign === "meet" ? ROOT_ROUTES.MEETINGS : ROOT_ROUTES.WEEK;
  return `${path}?auth=login`;
}
