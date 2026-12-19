interface FrameWindow {
  readonly self: unknown;
  readonly top: unknown;
}

/**
 * True when a host embedded their booking page on their own site in an
 * iframe. Reading `top` across origins is allowed for this comparison; a
 * browser that blocks it is also framed.
 */
export function isBookingPageFramed(win: FrameWindow = window): boolean {
  try {
    return win.self !== win.top;
  } catch {
    return true;
  }
}

/**
 * Links that leave the guest booking flow (the Compass app, the `/meet`
 * landing, cancel and reschedule pages) only render outside a frame, so
 * inside an embed they open in a new tab instead of breaking the iframe.
 */
export function bookingExitLinkProps(framed: boolean = isBookingPageFramed()): {
  target?: "_blank";
  rel?: "noopener";
} {
  return framed ? { target: "_blank", rel: "noopener" } : {};
}
