import { PublicBookingFooter } from "@booking-web/booking/PublicBookingFooter";
import { publicBookingBrandStyle } from "@booking-web/booking/public-booking-branding";
import { isBookingPageFramed } from "@booking-web/common/embed/booking-frame";
import { type BookingFooterSurface } from "@booking-web/telemetry/guest-booking-funnel";
import { type PropsWithChildren } from "react";
import {
  BOOKING_LOGO_DATA_URL_PATTERN,
  type BookingBranding,
} from "@core/types/booking-branding.contracts";

/**
 * A compact bar that stays at the bottom of the phone viewport while the
 * slot list scrolls under it (reschedule Confirm). Wrap a button and a
 * line of context only: a sticky box taller than the free space is
 * shifted up over earlier siblings, so forms must never use this.
 */
export const PUBLIC_BOOKING_ACTION_BAR_CLASS =
  "sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-border border-t bg-background px-4 py-3 shadow-[0_-8px_16px_-12px_var(--color-shadow-default)] sm:static sm:mx-0 sm:border-0 sm:px-0 sm:py-0 sm:shadow-none";

/** Quiet text link with a 44px tap target. Accent, not the footer brand link. */
export const PUBLIC_BOOKING_TEXT_LINK_CLASS =
  "c-focus-ring inline-flex min-h-11 items-center text-accent text-sm underline";

interface PublicBookingLayoutProps extends PropsWithChildren {
  wide?: boolean;
  /** Host booking pages show the footer CTA; the `/meet` landing does not. */
  showFooter?: boolean;
  /** The signed-in owner is viewing their own page: footer links home. */
  isOwner?: boolean;
  /** The host's color and logo, when they set them. */
  branding?: BookingBranding | null;
  /**
   * False when a paying host removed the Compass Meetings line. Guests then see
   * no footer; the owner still gets their link home.
   */
  showAttribution?: boolean;
  /** Which guest page this is, for footer click tracking. */
  footerSurface?: BookingFooterSurface;
}

/**
 * Public booking is a viewport-height page. The calendar shell clips
 * `html`/`body`/`#root` with `overflow: hidden`; this layout is itself
 * the scrollport (`h-dvh` + `overflow-y-auto` on `main`) so guests can
 * reach later time slots without the page overflowing the window.
 * `data-document-scroll` remains a fallback (see `index.css`).
 *
 * `main` pads the top only: a `sticky bottom-0` child of a scroll
 * container is clamped to the scroller's content edge, so bottom padding
 * here would float the action bar above the viewport with slots showing
 * beneath it. The footer carries the bottom spacing instead.
 */
export function PublicBookingLayout({
  children,
  wide = false,
  showFooter = true,
  isOwner = false,
  branding = null,
  showAttribution = true,
  footerSurface = "other",
}: PublicBookingLayoutProps) {
  const footer = showFooter && (isOwner || showAttribution);
  // Inside a host's iframe the frame is the viewport: same single
  // scrollport, less top space.
  const framed = isBookingPageFramed();
  // Only ever a raster data URL, never a link or script URL.
  const logoSrc =
    branding?.logo && BOOKING_LOGO_DATA_URL_PATTERN.test(branding.logo)
      ? branding.logo
      : null;
  return (
    <div
      data-document-scroll
      className="relative flex h-dvh flex-col overflow-hidden bg-background text-text"
      style={publicBookingBrandStyle(branding)}
    >
      <main
        className={`mx-auto flex min-h-0 w-full min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 ${framed ? "pt-4" : "pt-10"} ${
          footer ? "" : framed ? "pb-4" : "pb-10"
        } ${wide ? "max-w-3xl" : "max-w-lg"}`}
      >
        {logoSrc ? (
          // The heading names the host, so the logo is decorative.
          <img
            alt=""
            className="h-12 w-auto max-w-48 self-start object-contain"
            decoding="async"
            src={logoSrc}
          />
        ) : null}
        {children}
        {footer ? (
          <PublicBookingFooter
            isOwner={isOwner}
            framed={framed}
            surface={footerSurface}
          />
        ) : null}
      </main>
    </div>
  );
}
