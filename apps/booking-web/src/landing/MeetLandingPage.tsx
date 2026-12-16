import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import { MeetLandingExample } from "@booking-web/landing/MeetLandingExample";
import {
  MEET_CALENDLY_MONTHLY_SOURCE_URL,
  MEET_CALENDLY_PRICING_URL,
  MEET_COMPARISON_ROWS,
  MEET_LANDING_BENEFITS,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_DOCUMENT_TITLE,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_SUPPORTING,
  MEET_FREE_SUMMARY,
  MEET_LANDING_BOTTOM_CTA_LABEL,
  MEET_PAID_SUMMARY,
} from "@booking-web/landing/meet-landing.copy";
import {
  trackBookingLandingViewed,
  trackBookingSetupCtaClicked,
} from "@booking-web/telemetry/guest-booking-funnel";
import { useEffect, useRef } from "react";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { MarketingSiteShell } from "@web/landing/marketing/MarketingSiteShell";
import { MEET_LANDING_MASTHEAD } from "@web/landing/marketing/marketing-masthead.presets";

export function MeetLandingPage() {
  const setupHref = meetingSetupRootHref();
  const viewedRef = useRef(false);

  useBookingDocumentTitle(MEET_LANDING_DOCUMENT_TITLE);

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    trackBookingLandingViewed();
  }, []);

  return (
    <MarketingSiteShell masthead={MEET_LANDING_MASTHEAD} campaign="meet">
      <header className="flex flex-col items-start gap-4 border-border border-b pb-8">
        <p className="font-medium text-sm text-text-muted">
          Compass Meet · Part of Compass Calendar
        </p>
        <h1 className="text-balance font-[VT323,monospace] font-normal text-4xl leading-none sm:text-5xl">
          {MEET_LANDING_HEADLINE}
        </h1>
        <p className="max-w-lg text-base text-text-muted">
          {MEET_LANDING_SUPPORTING}
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <a
            className="c-focus-ring inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
            href={setupHref}
            onClick={() => trackBookingSetupCtaClicked("landing")}
          >
            {MEET_LANDING_CTA_LABEL}
          </a>
          <a
            className="c-focus-ring inline-flex min-h-11 items-center text-sm underline"
            href="#booking-example"
          >
            Try a sample booking
          </a>
        </div>
        <p className="text-sm text-text-muted">{MEET_FREE_SUMMARY}</p>
      </header>

      <section aria-labelledby="meet-how-heading" className="grid gap-4">
        <h2 id="meet-how-heading" className="font-semibold text-xl">
          From a link to a booked meeting
        </h2>
        <ol className="grid list-inside list-decimal gap-4 sm:grid-cols-3">
          <li>
            <strong>Set your hours.</strong> Connect a calendar and choose when
            people can book.
          </li>
          <li>
            <strong>Share your link.</strong> Guests see open times in their own
            time zone and don’t need an account.
          </li>
          <li>
            <strong>Meet.</strong> Bookings land on your calendar. Guests can
            move or cancel from their invite.
          </li>
        </ol>
      </section>

      <div id="booking-example">
        <MeetLandingExample />
      </div>

      <section aria-labelledby="meet-compare-heading" className="grid gap-3">
        <h2 id="meet-compare-heading" className="font-semibold text-xl">
          Compass Meet vs. Calendly
        </h2>
        <p>
          Both free plans give you a booking link. Compass also sends a
          day-before reminder if you turn it on.
        </p>
        <div className="rounded-md border border-border">
          <table
            aria-label="Compass Meet Free and Calendly Free comparison"
            className="w-full table-fixed border-collapse text-left text-xs sm:text-sm"
          >
            <thead>
              <tr>
                <th scope="col" className="p-2 sm:p-3">
                  Feature
                </th>
                <th scope="col" className="p-2 sm:p-3">
                  Compass Meet Free
                </th>
                <th scope="col" className="p-2 sm:p-3">
                  Calendly Free
                </th>
              </tr>
            </thead>
            <tbody>
              {MEET_COMPARISON_ROWS.map(([feature, compass, calendly]) => (
                <tr key={feature} className="border-border border-t align-top">
                  <th scope="row" className="p-2 font-medium sm:p-3">
                    {feature}
                  </th>
                  <td className="p-2 sm:p-3">{compass}</td>
                  <td className="p-2 sm:p-3">{calendly}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>{MEET_PAID_SUMMARY}</p>
        <p className="text-sm text-text-muted">
          See{" "}
          <a className="c-focus-ring underline" href="/pricing">
            Compass pricing
          </a>
          ,{" "}
          <a
            className="c-focus-ring underline"
            href={MEET_CALENDLY_MONTHLY_SOURCE_URL}
          >
            Calendly monthly pricing
          </a>{" "}
          and{" "}
          <a
            className="c-focus-ring underline"
            href={MEET_CALENDLY_PRICING_URL}
          >
            Calendly’s plans
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="meet-switch-heading" className="grid gap-3">
        <h2 id="meet-switch-heading" className="font-semibold text-xl">
          Switch one link, not your whole business
        </h2>
        <p>
          Keep your existing Calendly appointments where they are. Set up one
          Compass link, check it with a teammate, and swap the old link once
          you’re happy with it. Keep using Calendly for links that take payment
          or route clients to a team.
        </p>
        <details open>
          <summary className="c-focus-ring cursor-pointer font-medium">
            What else comes with Meet?
          </summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
            {MEET_LANDING_BENEFITS.map((benefit) => (
              <li key={benefit}>{benefit}</li>
            ))}
          </ul>
        </details>
        <p className="text-sm text-text-muted">
          Try the sample without signing in. To publish a link of your own,
          verify your account and connect a calendar. Your primary link stays
          available on Free, even if you stop using the paid Calendar plan.
        </p>
      </section>
      <section
        aria-labelledby="meet-start-heading"
        className="flex flex-col items-start gap-4 rounded-lg border border-border p-5 sm:p-7"
      >
        <h2 id="meet-start-heading" className="font-semibold text-xl">
          Start with one meeting you book every week
        </h2>
        <p className="max-w-lg text-text-muted">
          An intro call or a client check-in is enough. Set up the link, then
          try it with someone you know before sharing it with clients.
        </p>
        <a
          className="c-focus-ring inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
          href={setupHref}
          onClick={() => trackBookingSetupCtaClicked("landing_bottom")}
        >
          {MEET_LANDING_BOTTOM_CTA_LABEL}
        </a>
      </section>
    </MarketingSiteShell>
  );
}
