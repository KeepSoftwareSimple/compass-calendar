import { escapeHtml } from "@core/util/escape-html.util";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import {
  MEET_COMPARE_HEADING,
  MEET_COMPARE_LEDE,
  MEET_COMPARISON_ROWS,
  MEET_FAQS,
  MEET_FREE_SUMMARY,
  MEET_GUARANTEE_HEADLINE,
  MEET_GUARANTEE_QUALIFICATION,
  MEET_GUARANTEE_SUPPORT_EMAIL,
  MEET_GUARANTEE_TERMS,
  MEET_LANDING_CANONICAL_URL,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_FEATURES,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_HTML_TITLE,
  MEET_LANDING_META_DESCRIPTION,
  MEET_LANDING_SUPPORTING,
  MEET_PAYMENT_TRIAL_HEADLINE,
  MEET_PAYMENT_TRIAL_LEDE,
  MEET_PAYMENT_TRIAL_TERMS,
  MEET_PRICING_LEDE,
} from "./src/landing/meet-landing.copy";
import path from "node:path";

const MEET_LANDING_OG_IMAGE_URL =
  "https://www.compasscalendar.com/start/meetings-preview.png";

const MEET_LANDING_OG_IMAGE_ALT =
  "Compass Meetings product page showing a free booking link and available guest times.";

const MEET_LANDING_OG_TITLE =
  "Compass Meetings | A free booking link for your calendar";

/**
 * Signed-in hosts skip the landing page and open the Meet app, the same way
 * the homepage opens the calendar for them (calendar-web
 * src/landing/index.html). Runs before the page can paint. The app checks the
 * session and asks them to log in if it has expired. Explicit guest demo and
 * guarantee links stay on the public page, even for signed-in hosts.
 */
const SIGNED_IN_REDIRECT_SCRIPT = `<script>
      (() => {
        let auth;
        try {
          auth = JSON.parse(localStorage.getItem("compass.auth"));
        } catch {
          return;
        }
        const hasAuthenticated =
          typeof auth?.hasAuthenticated === "boolean"
            ? auth.hasAuthenticated
            : auth?.isGoogleAuthenticated === true;
        if (!hasAuthenticated || ["#booking-link-guarantee", "#booking-example"].includes(window.location.hash)) return;

        const app = new URL("${ROOT_ROUTES.MEETINGS}", window.location.origin);
        for (const [key, value] of new URLSearchParams(window.location.search)) {
          if (key.startsWith("utm_")) app.searchParams.set(key, value);
        }
        window.location.replace(app.href);
        document.documentElement.hidden = true;
      })();
    </script>`;

/** Base shell tags the landing page replaces with its own SEO values. */
const SUPERSEDED_BASE_META_TAGS = [
  /<meta\s+name="description"[\s\S]*?\/>/,
  /<meta\s+property="og:title"[\s\S]*?\/>/,
  /<meta\s+property="og:description"[\s\S]*?\/>/,
  /<meta\s+property="og:image"[\s\S]*?\/>/,
  /<meta\s+property="og:image:width"[\s\S]*?\/>/,
  /<meta\s+property="og:image:height"[\s\S]*?\/>/,
  /<meta\s+property="og:image:alt"[\s\S]*?\/>/,
  /<meta\s+name="twitter:title"[\s\S]*?\/>/,
  /<meta\s+name="twitter:description"[\s\S]*?\/>/,
  /<meta\s+name="twitter:image"[\s\S]*?\/>/,
];

/** Static HTML shell for bare `/meet`: SEO tags plus crawlable copy before React boots. */
export function renderMeetLandingHtml(baseIndexHtml: string): string {
  const jsonLd = JSON.stringify(
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "@id": `${MEET_LANDING_CANONICAL_URL}#app`,
      name: "Compass Meetings",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: MEET_LANDING_CANONICAL_URL,
      description: MEET_LANDING_META_DESCRIPTION,
      publisher: { "@id": "https://www.compasscalendar.com/#organization" },
      offers: {
        "@type": "Offer",
        name: "Meetings Free",
        price: "0",
        priceCurrency: "USD",
        url: "https://www.compasscalendar.com/pricing",
      },
    },
    null,
    2,
  );

  const headExtras = `
    ${SIGNED_IN_REDIRECT_SCRIPT}
    <title>${MEET_LANDING_HTML_TITLE}</title>
    <meta name="description" content="${escapeHtml(MEET_LANDING_META_DESCRIPTION)}" />
    <link rel="canonical" href="${MEET_LANDING_CANONICAL_URL}" />
    <meta property="og:url" content="${MEET_LANDING_CANONICAL_URL}" />
    <meta property="og:title" content="${escapeHtml(MEET_LANDING_OG_TITLE)}" />
    <meta property="og:description" content="${escapeHtml(MEET_LANDING_META_DESCRIPTION)}" />
    <meta property="og:image" content="${MEET_LANDING_OG_IMAGE_URL}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(MEET_LANDING_OG_IMAGE_ALT)}" />
    <meta name="twitter:title" content="${escapeHtml(MEET_LANDING_OG_TITLE)}" />
    <meta name="twitter:description" content="${escapeHtml(MEET_LANDING_META_DESCRIPTION)}" />
    <meta name="twitter:image" content="${MEET_LANDING_OG_IMAGE_URL}" />
    <script type="application/ld+json">${jsonLd}</script>`;

  const shellWithoutGenericSeo = SUPERSEDED_BASE_META_TAGS.reduce(
    (html, tag) => html.replace(tag, ""),
    baseIndexHtml,
  );
  const html = shellWithoutGenericSeo.replace(
    /<title>[\s\S]*?<\/title>/,
    headExtras,
  );

  const noscript = `
    <noscript>
      <main>
        <p>Compass Meetings · From the makers of <a href="/calendar">Compass Calendar</a></p>
        <h1>${escapeHtml(MEET_LANDING_HEADLINE)}</h1>
        <p>${escapeHtml(MEET_LANDING_SUPPORTING)}</p>
        <p>${escapeHtml(MEET_FREE_SUMMARY)}</p>
        <p><strong>${escapeHtml(MEET_PAYMENT_TRIAL_HEADLINE)}</strong></p>
        <p>${escapeHtml(MEET_PAYMENT_TRIAL_LEDE)} ${escapeHtml(MEET_PAYMENT_TRIAL_TERMS)}</p>
        <p><strong>${escapeHtml(MEET_GUARANTEE_HEADLINE)}</strong></p>
        <p><small>${escapeHtml(MEET_GUARANTEE_QUALIFICATION)} <a href="#booking-link-guarantee">How it works</a>.</small></p>
        <section id="booking-example">
          <h2>See what your clients see</h2>
          <p>Enable JavaScript to try the interactive guest booking example. No meeting is created and no email is sent.</p>
          <p><a href="${meetingSetupRootHref()}">${escapeHtml(MEET_LANDING_CTA_LABEL)}</a></p>
        </section>
        <ul>${MEET_LANDING_FEATURES.map((feature) => `<li><strong>${escapeHtml(feature.title)}</strong> ${escapeHtml(feature.body)}</li>`).join("")}</ul>
        <h2>${escapeHtml(MEET_COMPARE_HEADING)}</h2>
        <p>${escapeHtml(MEET_COMPARE_LEDE)}</p>
        <table aria-label="Compass Meetings Free and Calendly Free comparison">
          <thead><tr><th scope="col">Feature</th><th scope="col">Compass Meetings Free</th><th scope="col">Calendly Free</th></tr></thead>
          <tbody>${MEET_COMPARISON_ROWS.map(([feature, compass, calendly]) => `<tr><th scope="row">${escapeHtml(feature)}</th><td>${escapeHtml(compass)}</td><td>${escapeHtml(calendly)}</td></tr>`).join("")}</tbody>
        </table>
        <p>${escapeHtml(MEET_PRICING_LEDE)} <a href="/pricing">See pricing</a>.</p>
        <section id="booking-link-guarantee">
          <h2>Booking link guarantee</h2>
          <dl>${MEET_GUARANTEE_TERMS.map((term) => `<dt>${escapeHtml(term.title)}</dt><dd>${escapeHtml(term.body)}</dd>`).join("")}</dl>
          <p><a href="mailto:${MEET_GUARANTEE_SUPPORT_EMAIL}">Report a booking link problem to ${MEET_GUARANTEE_SUPPORT_EMAIL}</a>.</p>
        </section>
        <h2>Questions</h2>
        <dl>${MEET_FAQS.map((faq) => `<dt>${escapeHtml(faq.question)}</dt><dd>${escapeHtml(faq.answer)}</dd>`).join("")}</dl>
        <p><a href="${meetingSetupRootHref()}">${escapeHtml(MEET_LANDING_CTA_LABEL)}</a></p>
      </main>
    </noscript>`;

  return html.replace(
    '<div id="root"></div>',
    `${noscript}\n    <div id="root"></div>`,
  );
}

export async function writeMeetLandingHtml(outdir: string): Promise<void> {
  const basePath = path.resolve(import.meta.dir, "src/index.html");
  const baseIndexHtml = await Bun.file(basePath).text();
  await Bun.write(
    path.join(outdir, "meet-landing.html"),
    renderMeetLandingHtml(baseIndexHtml),
  );
}
