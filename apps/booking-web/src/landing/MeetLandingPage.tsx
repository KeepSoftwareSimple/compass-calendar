import "@booking-web/landing/meet-landing.css";
import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import { MeetHeroScene } from "@booking-web/landing/MeetHeroScene";
import { MeetLandingExample } from "@booking-web/landing/MeetLandingExample";
import {
  MEET_CALENDLY_MONTHLY_SOURCE_URL,
  MEET_CALENDLY_PRICING_URL,
  MEET_COMPARISON_ROWS,
  MEET_FREE_SUMMARY,
  MEET_LANDING_BENEFITS,
  MEET_LANDING_BOTTOM_CTA_LABEL,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_DOCUMENT_TITLE,
  MEET_LANDING_EYEBROW,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_STEPS,
  MEET_LANDING_SUPPORTING,
  MEET_PAID_SUMMARY,
} from "@booking-web/landing/meet-landing.copy";
import { PixelIcon } from "@booking-web/landing/PixelIcon";
import { useMeetLandingMotion } from "@booking-web/landing/use-meet-landing-motion";
import {
  trackBookingLandingViewed,
  trackBookingSetupCtaClicked,
} from "@booking-web/telemetry/guest-booking-funnel";
import { type CSSProperties, useEffect, useRef } from "react";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { CompassRose } from "@web/landing/marketing/CompassRose";
import { MarketingSiteShell } from "@web/landing/marketing/MarketingSiteShell";
import { MEET_LANDING_MASTHEAD } from "@web/landing/marketing/marketing-masthead.presets";

const revealDelay = (index: number) =>
  ({ "--reveal-delay": `${index * 110}ms` }) as CSSProperties;

export function MeetLandingPage() {
  const setupHref = meetingSetupRootHref();
  const viewedRef = useRef(false);
  const pageRef = useRef<HTMLDivElement>(null);

  useBookingDocumentTitle(MEET_LANDING_DOCUMENT_TITLE);
  useMeetLandingMotion(pageRef);

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    trackBookingLandingViewed();
  }, []);

  return (
    <MarketingSiteShell masthead={MEET_LANDING_MASTHEAD} campaign="meet">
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
              <a
                className="meet-cta c-focus-ring"
                href={setupHref}
                onClick={() => trackBookingSetupCtaClicked("landing")}
              >
                {MEET_LANDING_CTA_LABEL}
                <span className="meet-cta-arrow" aria-hidden="true">
                  →
                </span>
              </a>
              <a className="meet-link c-focus-ring" href="#booking-example">
                Try a sample booking
              </a>
            </div>
            <p className="meet-fine">
              <PixelIcon name="check" scale={2} />
              {MEET_FREE_SUMMARY}
            </p>
          </div>
          <MeetHeroScene />
        </header>

        <section aria-labelledby="meet-how-heading" className="meet-section">
          <div className="meet-reveal">
            <p className="meet-kicker">How it works</p>
            <h2 id="meet-how-heading" className="meet-h2">
              From a link to a booked meeting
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

        <section aria-labelledby="meet-try-heading" className="meet-section">
          <div className="meet-reveal">
            <p className="meet-kicker">Try it</p>
            <h2 id="meet-try-heading" className="meet-h2">
              Book a meeting the way your clients will
            </h2>
          </div>
          <div id="booking-example" className="meet-reveal">
            <MeetLandingExample />
          </div>
        </section>

        <section
          aria-labelledby="meet-compare-heading"
          className="meet-section"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Compare</p>
            <h2 id="meet-compare-heading" className="meet-h2">
              Compass Meet vs. Calendly
            </h2>
            <p className="meet-section-lede">
              Both free plans give you a booking link. Compass also sends a
              day-before reminder if you turn it on.
            </p>
          </div>
          <div className="meet-panel meet-reveal">
            <table
              aria-label="Compass Meet Free and Calendly Free comparison"
              className="meet-table"
            >
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col" className="meet-col-compass">
                    Compass Meet Free
                  </th>
                  <th scope="col">Calendly Free</th>
                </tr>
              </thead>
              <tbody>
                {MEET_COMPARISON_ROWS.map(([feature, compass, calendly]) => (
                  <tr key={feature}>
                    <th scope="row">{feature}</th>
                    <td className="meet-col-compass">{compass}</td>
                    <td>{calendly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="meet-reveal meet-compare-notes">
            <p>{MEET_PAID_SUMMARY}</p>
            <p className="meet-small">
              See{" "}
              <a className="c-focus-ring" href="/pricing">
                Compass pricing
              </a>
              ,{" "}
              <a
                className="c-focus-ring"
                href={MEET_CALENDLY_MONTHLY_SOURCE_URL}
              >
                Calendly monthly pricing
              </a>{" "}
              and{" "}
              <a className="c-focus-ring" href={MEET_CALENDLY_PRICING_URL}>
                Calendly’s plans
              </a>
              .
            </p>
          </div>
        </section>

        <section
          aria-labelledby="meet-switch-heading"
          className="meet-section meet-switch"
        >
          <div className="meet-reveal">
            <p className="meet-kicker">Switching</p>
            <h2 id="meet-switch-heading" className="meet-h2">
              Switch one link, not your whole business
            </h2>
            <p className="meet-section-lede">
              Keep your existing Calendly appointments where they are. Set up
              one Compass link, check it with a teammate, and swap the old link
              once you’re happy with it. Keep using Calendly for links that take
              payment or route clients to a team.
            </p>
            <p className="meet-small">
              Try the sample without signing in. To publish a link of your own,
              verify your account and connect a calendar. Your primary link
              stays available on Free, even if you stop using the paid Calendar
              plan.
            </p>
          </div>
          <div className="meet-panel meet-benefits-panel meet-reveal">
            <h3 className="meet-panel-title">What else comes with Meet</h3>
            <ul className="meet-benefits">
              {MEET_LANDING_BENEFITS.map((benefit) => (
                <li key={benefit}>
                  <PixelIcon name="check" scale={2} className="meet-check" />
                  {benefit}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="meet-start-heading"
          className="meet-band meet-reveal"
        >
          <CompassRose className="meet-band-rose" />
          <h2 id="meet-start-heading" className="meet-h2">
            Start with one meeting you book every week
          </h2>
          <p>
            An intro call or a client check-in is enough. Set up the link, then
            try it with someone you know before sharing it with clients.
          </p>
          <a
            className="meet-cta meet-cta-inverse c-focus-ring"
            href={setupHref}
            onClick={() => trackBookingSetupCtaClicked("landing_bottom")}
          >
            {MEET_LANDING_BOTTOM_CTA_LABEL}
            <span className="meet-cta-arrow" aria-hidden="true">
              →
            </span>
          </a>
        </section>
      </div>
    </MarketingSiteShell>
  );
}
