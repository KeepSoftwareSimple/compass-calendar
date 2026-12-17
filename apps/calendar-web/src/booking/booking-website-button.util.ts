/**
 * HTML for a "Book a time" button a host pastes into their own site. Inline
 * styles only, so it looks the same on Squarespace, Wix, WordPress or plain
 * HTML without a stylesheet. Opens the meeting page in a new tab, so the
 * page never has to allow framing.
 */
export function bookingWebsiteButtonHtml(bookingUrl: string): string {
  const href = bookingUrl.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const style = [
    "display:inline-block",
    "padding:12px 20px",
    "border-radius:8px",
    "background:#111827",
    "color:#ffffff",
    "font:600 16px/1.2 system-ui,-apple-system,sans-serif",
    "text-decoration:none",
  ].join(";");
  return `<a href="${href}" target="_blank" rel="noopener" style="${style}">Book a time</a>`;
}
