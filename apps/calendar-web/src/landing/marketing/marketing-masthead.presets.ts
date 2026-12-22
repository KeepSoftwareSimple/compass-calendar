/** Which Compass product the visitor is on (for the masthead menu). */
export type MarketingProduct = "overview" | "calendar" | "meet";

export const MARKETING_PRODUCTS_OVERVIEW_HREF = "/";

/** Last segment of the masthead folder path, after Compass /. */
export type MarketingMastheadLeaf =
  | "Landing page"
  | "Calendar"
  | "Meetings"
  | "For"
  | "BuJo"
  | "Guides"
  | "About"
  | "Compare";

export type MarketingMastheadConfig = {
  currentProduct: MarketingProduct;
  leaf: MarketingMastheadLeaf;
  /** Extra path segments before the leaf, e.g. For on /for/bujo */
  pathPrefix?: { label: string; href: string }[];
};

export const CALENDAR_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "Landing page",
} satisfies MarketingMastheadConfig;

export const CALENDAR_PRODUCT_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "Calendar",
} satisfies MarketingMastheadConfig;

export const MEET_LANDING_MASTHEAD = {
  currentProduct: "meet",
  leaf: "Meetings",
} satisfies MarketingMastheadConfig;

export const FOR_INDEX_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "For",
} satisfies MarketingMastheadConfig;

export const BUJO_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "BuJo",
  pathPrefix: [{ label: "For", href: "/for" }],
} satisfies MarketingMastheadConfig;

export const ABOUT_MASTHEAD = {
  currentProduct: "overview",
  leaf: "About",
} satisfies MarketingMastheadConfig;

export const COMPARE_MASTHEAD = {
  currentProduct: "meet",
  leaf: "Compare",
  pathPrefix: [{ label: "Meetings", href: "/meet" }],
} satisfies MarketingMastheadConfig;

export const GUIDES_MASTHEAD = {
  currentProduct: "overview",
  leaf: "Guides",
} satisfies MarketingMastheadConfig;

export const CALENDAR_GUIDE_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "Calendar",
  pathPrefix: [{ label: "Guides", href: "/guides" }],
} satisfies MarketingMastheadConfig;

export const MEET_GUIDE_MASTHEAD = {
  currentProduct: "meet",
  leaf: "Meetings",
  pathPrefix: [{ label: "Guides", href: "/guides" }],
} satisfies MarketingMastheadConfig;
