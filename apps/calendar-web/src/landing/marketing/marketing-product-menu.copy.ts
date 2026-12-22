import {
  MARKETING_PRODUCTS_OVERVIEW_HREF,
  type MarketingProduct,
} from "@web/landing/marketing/marketing-masthead.presets";

export type MarketingProductMenuItem = {
  id: MarketingProduct;
  label: string;
  href: string;
};

export const MARKETING_PRODUCT_MENU_ITEMS: MarketingProductMenuItem[] = [
  {
    id: "overview",
    label: "Compass",
    href: MARKETING_PRODUCTS_OVERVIEW_HREF,
  },
  {
    id: "calendar",
    label: "Compass Calendar",
    href: "/calendar",
  },
  {
    id: "meet",
    label: "Compass Meetings",
    href: "/meet",
  },
];
