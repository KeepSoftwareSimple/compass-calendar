import { type MarketingMastheadConfig } from "@web/landing/marketing/marketing-masthead-path";

export const CALENDAR_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "LANDING PAGE",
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
} satisfies MarketingMastheadConfig;

export const FOR_INDEX_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "FOR",
} satisfies MarketingMastheadConfig;

export const BUJO_LANDING_MASTHEAD = {
  currentProduct: "calendar",
  leaf: "BUJO",
  pathPrefix: [{ label: "FOR", href: "/for" }],
} satisfies MarketingMastheadConfig;
