/** Which Compass product the visitor is on (for the masthead menu). */
export type MarketingProduct = "overview" | "calendar" | "meet";

export const MARKETING_PRODUCTS_OVERVIEW_HREF = "/products";

/** Last segment of the masthead folder path, after COMPASS /. */
export type MarketingMastheadLeaf =
  | "LANDING PAGE"
  | "CALENDAR"
  | "MEET"
  | "PRODUCTS"
  | "FOR"
  | "BUJO";

export type MarketingMastheadConfig = {
  currentProduct: MarketingProduct;
  leaf: MarketingMastheadLeaf;
  /** Shown on mobile after COMPASS in the product menu trigger. */
  mobileBrandSuffix?: string;
  /** Extra path segments before the leaf, e.g. FOR on /for/bujo */
  pathPrefix?: { label: string; href: string }[];
};

export const CALENDAR_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "LANDING PAGE",
  mobileBrandSuffix: "CALENDAR",
} satisfies MarketingMastheadConfig;

export const CALENDAR_PRODUCT_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "CALENDAR",
  mobileBrandSuffix: "CALENDAR",
} satisfies MarketingMastheadConfig;

export const MEET_LANDING_MASTHEAD = {
  currentProduct: "meet",
  leaf: "MEET",
  mobileBrandSuffix: "MEET",
} satisfies MarketingMastheadConfig;

export const PRODUCTS_MASTHEAD = {
  currentProduct: "overview",
  leaf: "PRODUCTS",
  mobileBrandSuffix: "PRODUCTS",
} satisfies MarketingMastheadConfig;

export const FOR_INDEX_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "FOR",
  mobileBrandSuffix: "FOR",
} satisfies MarketingMastheadConfig;

export const BUJO_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "BUJO",
  mobileBrandSuffix: "BUJO",
  pathPrefix: [{ label: "FOR", href: "/for" }],
} satisfies MarketingMastheadConfig;
