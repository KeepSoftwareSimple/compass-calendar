import "@booking-web/landing/meet-landing.css";
import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import { MeetHeroScene } from "@booking-web/landing/MeetHeroScene";
import { MeetLandingExample } from "@booking-web/landing/MeetLandingExample";
import { MeetReliability } from "@booking-web/landing/MeetReliability";
import { MeetTestimonials } from "@booking-web/landing/MeetTestimonials";
import {
  MEET_ABOUT_HREF,
  MEET_CLOSING_BODY,
  MEET_CLOSING_HEADING,
  MEET_COMPARE_HEADING,
  MEET_COMPARE_LEDE,
  MEET_COMPARISON_ROWS,
  MEET_FAQ_HEADING,
  MEET_FAQS,
  MEET_FOUNDER_BODY,
  MEET_FOUNDER_HEADING,
  MEET_FOUNDER_NAME,
  MEET_FOUNDER_PHOTO_URL,
  MEET_FOUNDER_TITLE,
  MEET_FREE_SUMMARY,
  MEET_GUARANTEE_HEADLINE,
  MEET_GUARANTEE_QUALIFICATION,
  MEET_GUARANTEE_SUPPORT_EMAIL,
  MEET_GUARANTEE_TERMS,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_DOCUMENT_TITLE,
  MEET_LANDING_EYEBROW,
  MEET_LANDING_FEATURES,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_PRICING_CTA_LABEL,
  MEET_LANDING_PROOF,
  MEET_LANDING_STEPS,
  MEET_LANDING_SUPPORTING,
  MEET_PAYMENT_TRIAL_HEADLINE,
  MEET_PAYMENT_TRIAL_LEDE,
  MEET_PAYMENT_TRIAL_TERMS,
  MEET_PRICING_HEADING,
  MEET_PRICING_LEDE,
  MEET_PRICING_NOTE,
  MEET_PRICING_PLANS,
  MEET_SWITCH_HEADING,
  MEET_SWITCH_LEDE,
  MEET_SWITCH_NOTE,
  MEET_TESTIMONIALS,
} from "@booking-web/landing/meet-landing.copy";
import { PixelIcon } from "@booking-web/landing/PixelIcon";
import { useMeetLandingMotion } from "@booking-web/landing/use-meet-landing-motion";
import {
  MEET_STATUS_PAGE_URL,
  useMeetUptime,
} from "@booking-web/landing/use-meet-uptime";
import {
  type BookingSetupCtaSource,
  trackBookingLandingViewed,
  trackBookingSetupCtaClicked,
} from "@booking-web/telemetry/guest-booking-funnel";
import { useRouterState } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useRef } from "react";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { guideCampaignHref } from "@web/landing/guide-campaign";
import { CompassRose } from "@web/landing/marketing/CompassRose";
import { MarketingSiteShell } from "@web/landing/marketing/MarketingSiteShell";
import { MEET_LANDING_MASTHEAD } from "@web/landing/marketing/marketing-masthead.presets";

const revealDelay = (index: number) =>
  ({ "--reveal-delay": `${index * 110}ms` }) as CSSProperties;

const PRICING_ANCHOR = "#pricing";
const EXAMPLE_ANCHOR = "#booking-example";
const SWITCH_ANCHOR = "#switch-from-calendly";

/** A comparison cell: Yes and Not included get a mark beside the words. */
const comparisonCell = (value: string) => {
  if (value === "Yes" || value === "Not included") {
    return (
      <span className="meet-mark">
        <PixelIcon name={value === "Yes" ? "check" : "dash"} scale={2} />
        {value}
      </span>
    );
  }
  return value;
};

export function MeetLandingPage() {
  const search = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const campaignSource = new URL(`/meet${search}`, "https://compass.invalid");
  const setupHref = guideCampaignHref(campaignSource, meetingSetupRootHref());
  const viewedRef = useRef(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const uptime = useMeetUptime();

  useBookingDocumentTitle(MEET_LANDING_DOCUMENT_TITLE);
  useMeetLandingMotion(pageRef);

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    trackBookingLandingViewed();
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#booking-link-guarantee" || hash === EXAMPLE_ANCHOR) {
      const section = document.getElementById(hash.slice(1));
      section?.focus({ preventScroll: true });
      section?.scrollIntoView();
    }
  }, []);

  const setupCta = (source: BookingSetupCtaSource, inverse = false) => (
    <a
      className={
        inverse
          ? "meet-cta meet-cta-inverse c-focus-ring"
          : "meet-cta c-focus-ring"
      }
      href={setupHref}
      onClick={() => trackBookingSetupCtaClicked(source)}
    >
      {MEET_LANDING_CTA_LABEL}
      <span className="meet-cta-arrow" aria-hidden="true">
        →
      </span>
    </a>
  );

  return (
    <MarketingSiteShell
      masthead={MEET_LANDING_MASTHEAD}
      campaign="meet"
      liveStatus={
        MEET_STATUS_PAGE_URL
          ? { state: uptime?.state ?? null, href: `${MEET_STATUS_PAGE_URL}/` }
          : undefined
      }
    >
      <div ref={pageRef} className="meet-page">
        <header className="meet-hero">
          <div className="meet-hero-copy">
            <p className="meet-eyebrow">
              <PixelIcon name="meet" scale={2} />
              {MEET_LANDING_EYEBROW}
            </p>
            <h1 className="meet-display">{MEET_LANDING_HEADLINE}</h1>
            <p className="meet-lede">{MEET_LANDING_SUPPORTING}</p>
            <div className="meet-actions">
              {setupCta("landing")}
              <a className="meet-link c-focus-ring" href={EXAMPLE_ANCHOR}>
                Try a guest demo
              </a>
              <a className="meet-link c-focus-ring" href={SWITCH_ANCHOR}>
                Switch from Calendly
              </a>
            </div>
            <p className="meet-fine">
              <PixelIcon name="check" scale={2} />
              {MEET_FREE_SUMMARY}
            </p>
            <p className="meet-fine">
              <a className="meet-link c-focus-ring" href={PRICING_ANCHOR}>
                {MEET_PAYMENT_TRIAL_HEADLINE}
              </a>
            </p>
            <div className="meet-guarantee-preview">
              <p>
                <strong>{MEET_GUARANTEE_HEADLINE}</strong>
              </p>
              <p className="meet-guarantee-qualification">
                {MEET_GUARANTEE_QUALIFICATION}{" "}
                <a href="#booking-link-guarantee">How it works</a>.
              </p>
            </div>
          </div>
          <MeetHeroScene />
        </header>

        <ul className="meet-proof" aria-label="Highlights">
          {MEET_LANDING_PROOF.map((item) => (
            <li key={item}>
              <PixelIcon name="check" scale={2} />
              {item}
            </li>
          ))}
        </ul>

        <section aria-labelledby="meet-how-heading" className="meet-section">
          <div className="meet-reveal">
            <p className="meet-kicker">How it works</p>
            <h2 id="meet-how-heading" className="meet-h2">
              From a link to a meeting
            </h2>
          </div>
          <ol className="meet-steps meet-stagger">
            {MEET_LANDING_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="meet-step"
                style={revealDelay(index)}
              >
                <span className="meet-step-icon">
                  <PixelIcon
                    name={step.icon}
                    scale={3}
                    className="meet-step-glyph"
                  />
                </span>
                <span className="meet-step-num" aria-hidden="true">
                  0{index + 1}
                </span>
                <h3 className="meet-step-title">{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="booking-example"
          tabIndex={-1}
          aria-labelledby="meet-try-heading"
          className="meet-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Try it</p>
            <h2 id="meet-try-heading" className="meet-h2">
              See what your clients see
            </h2>
            <p className="meet-section-lede">
              Pick a time and walk through a booking. No meeting is created and
              no email is sent.
            </p>
          </div>
          <div className="meet-reveal">
            <MeetLandingExample />
          </div>
          <div className="meet-actions">
            {setupCta("landing")}
            <p className="meet-fine">Start free without a card.</p>
          </div>
        </section>

        <section
          aria-labelledby="meet-features-heading"
          className="meet-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Features</p>
            <h2 id="meet-features-heading" className="meet-h2">
              Everything a client meeting needs
            </h2>
          </div>
          <ul className="meet-features meet-stagger">
            {MEET_LANDING_FEATURES.map((feature, index) => (
              <li
                key={feature.title}
                className="meet-feature"
                style={revealDelay(index)}
              >
                <span className="meet-feature-icon">
                  <PixelIcon name={feature.icon} scale={2} />
                </span>
                <h3 className="meet-feature-title">{feature.title}</h3>
                <p>{feature.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="compare"
          aria-labelledby="meet-compare-heading"
          className="meet-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Compare</p>
            <h2 id="meet-compare-heading" className="meet-h2">
              {MEET_COMPARE_HEADING}
            </h2>
            <p className="meet-section-lede">{MEET_COMPARE_LEDE}</p>
          </div>
          <div className="meet-panel meet-reveal">
            <table
              aria-label="Compass Meetings Free and Calendly Free comparison"
              className="meet-table"
            >
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col" className="meet-col-compass">
                    Compass Meetings
                  </th>
                  <th scope="col">Calendly</th>
                </tr>
              </thead>
              <tbody>
                {MEET_COMPARISON_ROWS.map(([feature, compass, calendly]) => (
                  <tr key={feature}>
                    <th scope="row">{feature}</th>
                    <td className="meet-col-compass">
                      {comparisonCell(compass)}
                    </td>
                    <td>{comparisonCell(calendly)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <MeetReliability uptime={uptime} />

        <section
          id="booking-link-guarantee"
          tabIndex={-1}
          aria-labelledby="meet-guarantee-heading"
          className="meet-section"
        >
          <div>
            <p className="meet-kicker">Our promise</p>
            <h2 id="meet-guarantee-heading" className="meet-h2">
              Booking link guarantee
            </h2>
            <p className="meet-section-lede">{MEET_GUARANTEE_QUALIFICATION}</p>
          </div>
          <dl className="meet-guarantee-terms">
            {MEET_GUARANTEE_TERMS.map((term) => (
              <div key={term.title}>
                <dt>{term.title}</dt>
                <dd>{term.body}</dd>
              </div>
            ))}
          </dl>
          <p>
            <a href={`mailto:${MEET_GUARANTEE_SUPPORT_EMAIL}`}>
              Report a booking link problem to {MEET_GUARANTEE_SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>

        <section
          id="pricing"
          aria-labelledby="meet-pricing-heading"
          className="meet-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Pricing</p>
            <h2 id="meet-pricing-heading" className="meet-h2">
              {MEET_PRICING_HEADING}
            </h2>
            <p className="meet-section-lede">{MEET_PRICING_LEDE}</p>
          </div>
          <div className="meet-panel meet-trial-offer">
            <h3>{MEET_PAYMENT_TRIAL_HEADLINE}</h3>
            <p>{MEET_PAYMENT_TRIAL_LEDE}</p>
            <p className="meet-small">{MEET_PAYMENT_TRIAL_TERMS}</p>
          </div>
          <ul className="meet-plans meet-stagger">
            {MEET_PRICING_PLANS.map((plan, index) => (
              <li
                key={plan.name}
                className={
                  plan.featured ? "meet-plan meet-plan-featured" : "meet-plan"
                }
                style={revealDelay(index)}
              >
                <div className="meet-tb">
                  <span className="meet-tb-box" aria-hidden="true" />
                  <span className="meet-stripes" aria-hidden="true" />
                  <h3 className="meet-tbt">{plan.name}</h3>
                  <span className="meet-stripes" aria-hidden="true" />
                </div>
                <div className="meet-plan-body">
                  <p className="meet-plan-price">
                    <span className="meet-plan-amount">{plan.price}</span>{" "}
                    <span className="meet-plan-cadence">{plan.cadence}</span>
                  </p>
                  <p className="meet-plan-summary">{plan.summary}</p>
                  <ul className="meet-benefits">
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <PixelIcon
                          name="check"
                          scale={2}
                          className="meet-check"
                        />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
          <div className="meet-reveal meet-plan-actions">
            {setupCta("landing_pricing")}
            <p className="meet-small">{MEET_PRICING_NOTE}</p>
          </div>
        </section>

        <section
          id="switch-from-calendly"
          aria-labelledby="meet-switch-heading"
          className="meet-section meet-switch"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Switching</p>
            <h2 id="meet-switch-heading" className="meet-h2">
              {MEET_SWITCH_HEADING}
            </h2>
            <p className="meet-section-lede">{MEET_SWITCH_LEDE}</p>
            <p className="meet-small meet-switch-note">{MEET_SWITCH_NOTE}</p>
            <div className="meet-actions">
              {setupCta("landing")}
              <a
                className="meet-link c-focus-ring"
                href={guideCampaignHref(campaignSource, "/for/calendly-users")}
              >
                Read the Calendly switch guide
              </a>
            </div>
          </div>
          <aside
            aria-labelledby="meet-founder-heading"
            className="meet-panel meet-founder meet-reveal"
          >
            <img
              src={MEET_FOUNDER_PHOTO_URL}
              alt={MEET_FOUNDER_NAME}
              width="96"
              height="96"
              loading="lazy"
              decoding="async"
            />
            <div className="meet-founder-text">
              <h3 id="meet-founder-heading" className="meet-panel-title">
                {MEET_FOUNDER_HEADING}
              </h3>
              <p>{MEET_FOUNDER_BODY}</p>
              <p className="meet-founder-name">
                {MEET_FOUNDER_NAME}
                <span className="meet-small"> · {MEET_FOUNDER_TITLE}</span>
              </p>
              <p className="meet-founder-links">
                <a className="c-focus-ring" href={MEET_ABOUT_HREF}>
                  About Compass
                </a>
              </p>
            </div>
          </aside>
        </section>

        <MeetTestimonials testimonials={MEET_TESTIMONIALS} />

        <section
          aria-labelledby="meet-faq-heading"
          className="meet-section meet-faq-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">FAQ</p>
            <h2 id="meet-faq-heading" className="meet-h2">
              {MEET_FAQ_HEADING}
            </h2>
          </div>
          <div className="meet-faq meet-reveal">
            {MEET_FAQS.map((faq) => (
              <details key={faq.question} className="meet-faq-item">
                <summary className="c-focus-ring">{faq.question}</summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="meet-start-heading"
          className="meet-band meet-reveal"
        >
          <CompassRose className="meet-band-rose" />
          <h2 id="meet-start-heading" className="meet-h2">
            {MEET_CLOSING_HEADING}
          </h2>
          <p>{MEET_CLOSING_BODY}</p>
          <div className="meet-actions">
            {setupCta("landing_bottom", true)}
            <a
              className="meet-link meet-link-inverse c-focus-ring"
              href={PRICING_ANCHOR}
            >
              {MEET_LANDING_PRICING_CTA_LABEL}
            </a>
          </div>
        </section>
      </div>
    </MarketingSiteShell>
  );
}
