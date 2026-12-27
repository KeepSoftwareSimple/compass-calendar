import { SUPPORT_EMAIL } from "@core/constants/core.constants";
import { renderMeetLandingHtml } from "./render-meet-landing-html";
import {
  MEET_FAQS,
  MEET_LANDING_CANONICAL_URL,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_HTML_TITLE,
  MEET_LANDING_META_DESCRIPTION,
} from "./src/landing/meet-landing.copy";

const MEET_LANDING_OG_TITLE =
  "Compass Meetings | A free booking link for your calendar";

import { describe, expect, it } from "bun:test";
import path from "node:path";

describe("renderMeetLandingHtml", () => {
  it("injects landing SEO tags and crawlable copy", async () => {
    const baseIndexHtml = await Bun.file(
      path.resolve(import.meta.dir, "src/index.html"),
    ).text();
    const html = renderMeetLandingHtml(baseIndexHtml);

    expect(html).toContain(`<title>${MEET_LANDING_HTML_TITLE}</title>`);
    expect(html).toContain(MEET_LANDING_META_DESCRIPTION);
    expect(html).toContain(`href="${MEET_LANDING_CANONICAL_URL}"`);
    expect(html).toContain(MEET_LANDING_HEADLINE);
    expect(html).toContain("More client meetings. Fewer emails.");
    expect(html).toContain("Send one free link instead of trading emails");
    expect(html).toContain(
      "Set up your link before signing up. No card or trial.",
    );
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain("<noscript>");
    expect(html).toContain('id="booking-link-guarantee"');
    expect(html).toContain('id="booking-example"');
    expect(html).toContain(
      "Enable JavaScript to try the interactive guest booking example.",
    );
    expect(html).toContain("at least one continuous minute because of Compass");
    expect(html).toContain("One award per account per rolling 12 months");
    expect(html).toContain("Report the problem within 30 days");
    expect(html).toContain(`href="mailto:${SUPPORT_EMAIL}"`);
    const jsonLd = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )?.[1];
    expect(JSON.parse(jsonLd ?? "null")).toMatchObject({
      "@type": "WebApplication",
      name: "Compass Meetings",
      url: MEET_LANDING_CANONICAL_URL,
      offers: { name: "Meetings Free", price: "0", priceCurrency: "USD" },
    });
    expect(html).toContain('<a href="/calendar">Compass Calendar</a>');
    expect(html).toContain('<a href="/pricing">See pricing</a>');
    expect(html).not.toContain("before every meeting");
    expect(html).toContain("If the meeting is less than an hour away");
    expect(html).toContain("Compass Pro is $7.99 a month");
    expect(html).toContain("Try paid bookings free for 30 days");
    expect(html).toContain("after Stripe is ready");
    expect(html).toContain(
      "without a Compass billing card or automatic charge",
    );
    expect(html).toContain("One trial per verified, eligible account");
    expect(html).toContain("Subscribe for $7.99/month");
    expect(html).toContain("New paid bookings pause when the trial ends");
    expect(html).toContain("Compass Calendar, our fast calendar, is free.");
    expect(html).toContain(
      "in US dollars by card before the booking is confirmed",
    );
    expect(html).toContain("Compass charges no transaction fee");
    expect(html).toContain("Standard Stripe processing fees apply");
    expect(html).toContain("Free meeting types keep working");
    expect(html).toContain("Paid meeting types stop accepting new bookings");
    expect(html).not.toContain("doesn’t collect payment before the booking");
    for (const faq of MEET_FAQS) {
      expect(html).toContain(`<dt>${faq.question}</dt>`);
    }
  });

  it("sends signed-in hosts to the Meet app before the landing paints", async () => {
    const baseIndexHtml = await Bun.file(
      path.resolve(import.meta.dir, "src/index.html"),
    ).text();
    const html = renderMeetLandingHtml(baseIndexHtml);
    const head = html.slice(0, html.indexOf("</head>"));

    expect(head).toContain('localStorage.getItem("compass.auth")');
    expect(head).toContain('new URL("/meetings", window.location.origin)');
    expect(head).toContain("window.location.replace(app.href)");
    expect(head).toContain(
      '["#booking-link-guarantee", "#booking-example"].includes(window.location.hash)',
    );
    // Only the bare /meet shell redirects; host pages share the base shell.
    expect(baseIndexHtml).not.toContain(
      'new URL("/meetings", window.location.origin)',
    );
    expect(baseIndexHtml).not.toContain("window.location.replace(app.href)");
    expect(baseIndexHtml).not.toContain('rel="canonical"');
    expect(baseIndexHtml).not.toContain('property="og:url"');
  });

  it("replaces generic shell SEO tags instead of stripping the landing ones", async () => {
    const baseIndexHtml = await Bun.file(
      path.resolve(import.meta.dir, "src/index.html"),
    ).text();
    const html = renderMeetLandingHtml(baseIndexHtml);

    expect(html).toContain(
      `<meta property="og:title" content="${MEET_LANDING_OG_TITLE}" />`,
    );
    expect(html).not.toContain(
      'content="Booking pages by Compass Meetings" />',
    );
    expect(html.match(/property="og:image"/g)).toHaveLength(1);
    expect(html).toContain(
      'property="og:image" content="https://www.compasscalendar.com/start/meetings-preview.png"',
    );
    expect(html.match(/property="og:image:width"/g)).toHaveLength(1);
    expect(html.match(/property="og:image:height"/g)).toHaveLength(1);
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html.match(/property="og:image:alt"/g)).toHaveLength(1);
    expect(html).not.toContain("/og-image.png");
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain(
      `<meta name="description" content="${MEET_LANDING_META_DESCRIPTION}" />`,
    );
  });
});
