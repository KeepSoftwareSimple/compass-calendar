import { type Conference } from "@core/types/event-attendance.contracts";
import { escapeHtml } from "@core/util/escape-html.util";
import {
  looksLikeHtml,
  plainTextToDescriptionHtml,
} from "@web/components/DescriptionEditor/plain-text-description";

/** A link attached to an event: the provider's meeting link, a URL used as
 * the location, or a URL in the description. */
export type EventLink = { url: string; label: string | null };

type EventLinkSource = {
  conference?: Pick<Conference, "url" | "label"> | null;
  location?: string | null;
  description?: string | null;
};

const DESCRIPTION_HREF_PATTERN = /href=["'](https?:[^"']+)["']/gi;
const PLAIN_URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;
// Compass booking events carry their own cancel/reschedule links and a
// "Make your own free booking page" footer in the description. Those manage
// the booking or advertise Compass; they are not meeting links.
const BOOKING_MANAGE_URL_PATTERN =
  /\/meet\/(?:[^?#]*\/)?(cancel|reschedule)\b[^?#]*\?(?:[^#]*&)?token=/i;
const BOOKING_ATTRIBUTION_URL_PATTERN =
  /\/meet\/?\?(?:[^#]*&)?utm_campaign=booked_with(?:[&#]|$)/i;

const isBookingOwnLink = (href: string) =>
  BOOKING_MANAGE_URL_PATTERN.test(href) ||
  BOOKING_ATTRIBUTION_URL_PATTERN.test(href);

function httpHref(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function trimTrailingPunctuation(raw: string): string {
  let candidate = raw;
  while (candidate.length > 0 && /[.,)>]$/.test(candidate)) {
    candidate = candidate.slice(0, -1);
  }
  return candidate;
}

/** http(s) URLs in description text or HTML, in order, possibly repeated. */
export function* urlsFromDescription(description: string): Generator<string> {
  for (const match of description.matchAll(DESCRIPTION_HREF_PATTERN)) {
    const href = match[1] ? httpHref(match[1].replaceAll("&amp;", "&")) : null;
    if (href) yield href;
  }

  for (const match of description.matchAll(PLAIN_URL_PATTERN)) {
    const href = httpHref(
      trimTrailingPunctuation(match[0].replaceAll("&amp;", "&")),
    );
    if (href) yield href;
  }
}

/** Every link on an event, meeting link first, without duplicates. */
export function getEventLinks(source: EventLinkSource): EventLink[] {
  const links: EventLink[] = [];
  const seen = new Set<string>();
  const add = (raw: string | null | undefined, label: string | null) => {
    const href = raw ? httpHref(raw.trim()) : null;
    if (!href || seen.has(href) || isBookingOwnLink(href)) {
      return;
    }
    seen.add(href);
    links.push({ url: href, label });
  };

  add(source.conference?.url, source.conference?.label ?? null);
  add(source.location, null);
  for (const url of urlsFromDescription(source.description ?? "")) {
    add(url, null);
  }
  return links;
}

/** Short, readable form of a link: host and path, no scheme or query. */
export function formatLinkText(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${host}${path}`.replace(/\/$/, "");
  } catch {
    return url;
  }
}

/** A typed or pasted link as an http(s) URL, adding https:// when the user
 * left it off. Null when it isn't a link. */
export function normalizeLinkInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const href = httpHref(withScheme);
  if (!href) return null;
  // "notes" is not a link; "zoom.us/j/1" is.
  return new URL(href).hostname.includes(".") ? href : null;
}

/** The description with the link added as its own line, so it syncs to the
 * provider like any other description link. */
export function appendLinkToDescription(
  description: string,
  url: string,
): string {
  const existing = description.trim()
    ? looksLikeHtml(description)
      ? description
      : plainTextToDescriptionHtml(description)
    : "";
  const safe = escapeHtml(url);
  return `${existing}<p><a href="${safe}">${safe}</a></p>`;
}
