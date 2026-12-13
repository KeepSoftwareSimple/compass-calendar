/** Last segment of the masthead folder path, after COMPASS /. */
export type MarketingMastheadLeaf =
  | "LANDING PAGE"
  | "MEET"
  | "PRODUCTS"
  | "FOR"
  | "BUJO";

export type MarketingMastheadConfig = {
  currentProduct: import("@web/landing/marketing/marketing-product").MarketingProduct;
  leaf: MarketingMastheadLeaf;
  /** Shown on mobile after COMPASS in the product menu trigger. */
  mobileBrandSuffix?: string;
  /** Extra path segments before the leaf, e.g. FOR on /for/bujo */
  pathPrefix?: { label: string; href: string }[];
};
