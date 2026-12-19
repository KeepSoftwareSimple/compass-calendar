/**
 * HTML for a "Book a time" button a host pastes into their own site. Inline
 * styles only, so it looks the same on Squarespace, Wix, WordPress or plain
 * HTML without a stylesheet. Opens the meeting page in a new tab.
 */
export function bookingWebsiteButtonHtml(bookingUrl: string): string {
  const href = escapeHtmlAttribute(bookingUrl);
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

/** Tall enough for the month grid and a day's times without inner scroll. */
const INLINE_EMBED_MIN_HEIGHT_PX = 720;

/**
 * HTML for the meeting page itself, inline on the host's site. A plain
 * iframe (no script), so it pastes into any site builder's HTML block. The
 * guest booking pages allow framing; links that leave the booking flow open
 * in a new tab from inside the frame.
 */
export function bookingInlineEmbedHtml(bookingUrl: string): string {
  const src = escapeHtmlAttribute(bookingUrl);
  const style = [
    "width:100%",
    `min-height:${INLINE_EMBED_MIN_HEIGHT_PX}px`,
    "border:0",
  ].join(";");
  return `<iframe src="${src}" title="Book a time" style="${style}" loading="lazy"></iframe>`;
}

function escapeHtmlAttribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
}
