/** Which Compass product the visitor is on (for the masthead menu). */
export type MarketingProduct = "overview" | "calendar" | "meet";

export const MARKETING_PRODUCTS_OVERVIEW_HREF = "/products";

/** Last segment of the masthead folder path, after Compass /. */
export type MarketingMastheadLeaf =
  | "Landing page"
  | "Calendar"
  | "Meet"
  | "Products"
  | "For"
  | "BuJo";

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
  leaf: "Meet",
} satisfies MarketingMastheadConfig;

export const PRODUCTS_MASTHEAD = {
  currentProduct: "overview",
  leaf: "Products",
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
