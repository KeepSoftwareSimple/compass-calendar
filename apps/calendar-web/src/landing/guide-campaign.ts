const campaignKeys = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_id",
  "utm_term",
  "utm_content",
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "oppref",
] as const;

/** Keep the static anchor intact unless an allowlisted campaign value is added. */
export function guideCampaignHref(source: URL, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const destination = new URL(href, source.origin);
  if (destination.origin !== source.origin) return href;

  let changed = false;
  for (const key of campaignKeys) {
    // Do not turn ambiguous source parameters into valid single-valued tags.
    if (source.searchParams.getAll(key).length !== 1) continue;
    const value = source.searchParams.get(key);
    if (
      key === "oppref" &&
      (!value || value !== value.trim() || value.length > 2048)
    ) {
      continue;
    }
    if (value && !destination.searchParams.has(key)) {
      destination.searchParams.set(key, value);
      changed = true;
    }
  }
  return changed
    ? destination.pathname + destination.search + destination.hash
    : href;
}
