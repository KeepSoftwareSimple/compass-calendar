export const LANDING_PATH = "/start";
export const LANDING_HTML = "start.html";
export const LANDING_ASSET_DIR = "start";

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
