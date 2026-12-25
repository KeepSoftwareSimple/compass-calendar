export const LANDING_PATH = "/start";
export const LANDING_HTML = "start.html";
export const LANDING_ASSET_DIR = "start";

export const FOR_INDEX_HTML = "for.html";
export const CALENDLY_SWITCH_HTML = "for/calendly-users.html";
/** Audience pages under /for that share the guide layout, keyed by path. */
export const FOR_GUIDE_PAGES = {
  "/for/calendly-users": CALENDLY_SWITCH_HTML,
  "/for/savvycal-users": "for/savvycal-users.html",
  "/for/coaches": "for/coaches.html",
  "/for/consultants": "for/consultants.html",
  "/for/small-businesses": "for/small-businesses.html",
} as const;
export const BUJO_LANDING_HTML = "for/bujo.html";
export const BUJO_LANDING_ASSET_DIR = "for/bujo";
export const CALENDAR_PRODUCT_HTML = "calendar.html";
export const GUIDES_INDEX_HTML = "guides.html";
export const WORK_PERSONAL_GUIDE_HTML = "work-and-personal-calendars.html";
export const ABOUT_HTML = "about.html";
/** Comparison pages for ad and search traffic, keyed by path. */
export const COMPARE_PAGES = {
  "/calendly-alternative": "calendly-alternative.html",
  "/savvycal-alternative": "savvycal-alternative.html",
  "/tidycal-alternative": "tidycal-alternative.html",
} as const;

// Static marketing pages keyed by path.
const marketingPages: Record<string, string> = {
  "/for": FOR_INDEX_HTML,
  ...FOR_GUIDE_PAGES,
  "/for/bujo": BUJO_LANDING_HTML,
  "/calendar": CALENDAR_PRODUCT_HTML,
  "/guides": GUIDES_INDEX_HTML,
  "/guides/work-and-personal-calendars": WORK_PERSONAL_GUIDE_HTML,
  "/about": ABOUT_HTML,
  ...COMPARE_PAGES,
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

// Retired pages and where their visitors now land.
const retiredPages: Record<string, string> = {
  // The products overview now lives on the homepage, under one plan.
  "/products": "/#plan",
  // The Calendly guide moved to a shorter address.
  "/for/switch-from-calendly": "/for/calendly-users",
};

// Keep campaign tags on a moved page; a target's #fragment stays last.
function withSearch(target: string, search: string): string {
  if (!search) return target;
  const hash = target.indexOf("#");
  return hash === -1
    ? `${target}${search}`
    : `${target.slice(0, hash)}${search}${target.slice(hash)}`;
}

export function redirectLegacyLanding(url: URL): Response | undefined {
  const pathname = url.pathname.replace(/\/+$/, "");
  const retired = retiredPages[pathname];
  if (retired) {
    return new Response(null, {
      status: 301,
      headers: { Location: withSearch(retired, url.search) },
    });
  }
  if (pathname !== LANDING_PATH) return undefined;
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
