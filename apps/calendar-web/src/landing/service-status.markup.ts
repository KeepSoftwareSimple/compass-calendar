/**
 * The service-status disclosure's markup, owned here.
 *
 * `renderStatusOverview` in `service-status.js` finds this structure by class
 * and tag (`details.service-status`, `.status-overview-label`, the `ul`), and
 * when the heading is missing it falls back to writing the status label into
 * `summary`. On the real page that summary holds the footer pixel pirate, so a
 * renamed class replaces the pirate with "All clear".
 *
 * Production used to be the only place this markup existed: the build injected
 * it as a string literal and the renderer's test built its own shorter
 * fixture, so the two could disagree with every check still green. The build
 * and that test both take it from here now, which is why the fallback can no
 * longer fire unnoticed.
 */

export const SERVICE_STATUS_START_MARKER = "<!-- status-start -->";
export const SERVICE_STATUS_END_MARKER = "<!-- status-end -->";

/** Opens the disclosure in front of the footer pirate the markers wrap. */
const disclosureOpen = '<details class="service-status"><summary>';

/** Closes the trigger, then the panel `renderStatusOverview` fills. */
const disclosurePanel = (statusOrigin: string): string =>
  `<span class="sr-only">Service status</span></summary>
        <div class="status-panel">
          <div class="status-panel-heading">
            <span class="status-overview-label" data-health="unknown">Status unavailable</span>
            <a class="status-history" href="${statusOrigin}/" target="_blank" rel="noopener noreferrer" aria-label="Status history (opens in a new tab)">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M2 2.5v3.8h3.8M2.3 6a5.9 5.9 0 1 1 .3 4.7M8 4.8V8l2.2 1.4" />
              </svg>
              <span class="status-history-tip" aria-hidden="true">Status history</span>
            </a>
          </div>
          <ul aria-label="Service status" hidden></ul>
        </div>
      </details>`;

/**
 * Wraps the landing page's footer pirate in the status disclosure. Function
 * replacers keep `$` sequences in the markup from being read as backreferences.
 */
export function injectServiceStatusDisclosure(
  landingHtml: string,
  statusOrigin: string,
): string {
  return landingHtml
    .replace(SERVICE_STATUS_START_MARKER, () => disclosureOpen)
    .replace(SERVICE_STATUS_END_MARKER, () => disclosurePanel(statusOrigin));
}

/** Marketing footers render the pirate via React; wrap it for status injection. */
export function wrapMarketingFooterPirateForStatus(html: string): string {
  if (html.includes(SERVICE_STATUS_START_MARKER)) {
    return html;
  }
  return html
    .replace(
      /(<nav aria-label="More about Compass">\s*)(<span class="site-pirate">)/u,
      `$1${SERVICE_STATUS_START_MARKER}$2`,
    )
    .replace(
      /(<span class="site-pirate">[\s\S]*?<\/span>)(\s*<a class="desktop-auth-link")/u,
      `$1${SERVICE_STATUS_END_MARKER}$2`,
    );
}
