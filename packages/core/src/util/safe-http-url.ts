/** True when `url` parses as an absolute http: or https: URL. */
export function isHttpOrHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Returns `url` only when it is an absolute http: or https: URL. */
export function toHttpOrHttpsHref(url: string): string | undefined {
  return isHttpOrHttpsUrl(url) ? url : undefined;
}
