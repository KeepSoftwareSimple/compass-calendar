import { PublicBookingLayout } from "@booking-web/booking/PublicBookingLayout";
import { useBookingDocumentTitle } from "@booking-web/booking/use-booking-document-title";
import { MeetLandingExample } from "@booking-web/landing/MeetLandingExample";
import {
  MEET_LANDING_BENEFITS,
  MEET_LANDING_CTA_LABEL,
  MEET_LANDING_DOCUMENT_TITLE,
  MEET_LANDING_HEADLINE,
  MEET_LANDING_SUPPORTING,
} from "@booking-web/landing/meet-landing.copy";
import {
  trackBookingLandingViewed,
  trackBookingSetupCtaClicked,
} from "@booking-web/telemetry/guest-booking-funnel";
import { useEffect, useRef } from "react";
import { meetingSetupRootHref } from "@web/booking/meeting-setup.search";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";

const PATH_LINK_CLASS = "c-focus-ring no-underline hover:underline";

/**
 * The same folder path the other landing pages use: each part links one
 * level up. `/` is same-origin in every deploy.
 */
function MeetLandingPath() {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-2 font-[VT323,monospace] text-text-muted text-xl leading-none"
    >
      <a
        className={`${PATH_LINK_CLASS} inline-flex items-center gap-1.5 text-accent`}
        href="/"
      >
        <svg
          className="size-4"
          viewBox="0 0 16 16"
          aria-hidden="true"
          shapeRendering="crispEdges"
          fill="currentColor"
        >
          <path d="M5 0h6v1H5zM3 1h2v1H3zm8 0h2v1h-2zM2 2h1v1H2zm11 0h1v1h-1zM1 3h1v2H1zm13 0h1v2h-1zM0 5h1v6H0zm15 0h1v6h-1zM1 11h1v2H1zm13 0h1v2h-1zM2 13h1v1H2zm11 0h1v1h-1zM3 14h2v1H3zm8 0h2v1h-2zM5 15h6v1H5zM7 3h2v2H7zM6 5h4v3H6z" />
          <path d="M6 8h4v2H6zm1 2h2v3H7z" opacity="0.4" />
        </svg>
        COMPASS
      </a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">MEET</span>
    </nav>
  );
}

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
    <PublicBookingLayout showFooter={false} wide>
      <header className="flex flex-col items-start gap-3">
        <MeetLandingPath />
        <h1 className="text-balance font-[VT323,monospace] font-normal text-4xl leading-none sm:text-5xl">
          {MEET_LANDING_HEADLINE}
        </h1>
        <p className="max-w-lg text-base text-text-muted">
          {MEET_LANDING_SUPPORTING}
        </p>
        <ul className="flex max-w-lg list-disc flex-col gap-1 pl-5 text-sm">
          {MEET_LANDING_BENEFITS.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
        <a
          className="c-focus-ring mt-2 inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-medium text-on-accent text-sm hover:bg-accent-hover"
          href={setupHref}
          onClick={() => trackBookingSetupCtaClicked("landing")}
        >
          {MEET_LANDING_CTA_LABEL}
        </a>
      </header>
      <MeetLandingExample />
      <div className="flex justify-center border-border border-t pt-6">
        <PixelPirate decorative className="size-[18px]" />
      </div>
    </PublicBookingLayout>
  );
}
