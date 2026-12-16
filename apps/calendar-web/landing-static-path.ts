export const LANDING_PATH = "/start";
export const LANDING_HTML = "start.html";
export const LANDING_ASSET_DIR = "start";

export const FOR_INDEX_HTML = "for.html";
export const BUJO_LANDING_HTML = "for/bujo.html";
export const BUJO_LANDING_ASSET_DIR = "for/bujo";
export const CALENDAR_PRODUCT_HTML = "calendar.html";
export const PRODUCTS_HTML = "products.html";

// Static marketing pages keyed by path.
const marketingPages: Record<string, string> = {
  "/for": FOR_INDEX_HTML,
  "/for/bujo": BUJO_LANDING_HTML,
  "/calendar": CALENDAR_PRODUCT_HTML,
  "/products": PRODUCTS_HTML,
};

// These query links previously opened a tool or modal through the root SPA
// route. Leave them with the router so their intent survives the new homepage.
const appSearchKeys = [
  "auth",
  "checkout",
  "focus",
  "meetingSetup",
  "plan",
  "play",
  "promo",
  "quickAdd",
  "settings",
  "token",
];

export function isHomepageRequest(url: URL): boolean {
  return (
    url.pathname === "/" &&
    !(url.searchParams.has("provider") && url.searchParams.has("status")) &&
    !appSearchKeys.some((key) => url.searchParams.has(key))
  );
}

export function redirectLegacyLanding(url: URL): Response | undefined {
  if (url.pathname.replace(/\/+$/, "") !== LANDING_PATH) return undefined;
  return new Response(null, {
    status: 302,
    headers: { Location: `/${url.search}`, "Cache-Control": "no-cache" },
  });
}

export function normalizeLandingPath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

export function forPageHtml(url: URL): string | undefined {
  return marketingPages[normalizeLandingPath(url.pathname)];
}
