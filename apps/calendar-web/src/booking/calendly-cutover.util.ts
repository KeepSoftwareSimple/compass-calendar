import {
  BookingMeetingTypeIdSchema,
  BookingSlugSchema,
} from "@core/types/booking.contracts";

type CutoverPlacement =
  | "website"
  | "signature"
  | "profile"
  | "template"
  | "automation";

type CutoverDraft = Readonly<{
  calendlyUrl: string;
  compassUrl: string;
  placement: CutoverPlacement;
  guestViewChecked: boolean;
  switched: boolean;
}>;

/** No I/O: the host changes the placement and keeps old meetings in Calendly. */
type CutoverAction = "confirm-guest-view" | "record-switch" | "record-rollback";

const calendlyOrigins = new Set([
  "https://calendly.com",
  "https://www.calendly.com",
]);
const compassOrigins = new Set([
  "https://compasscalendar.com",
  "https://www.compasscalendar.com",
  "https://book.compasscalendar.com",
  "https://staging.compasscalendar.com",
]);

function safeBookingUrl(input: string, allowType = false): URL | null {
  // Reject rather than silently strip query data, which may change link behavior.
  const value = input.trim();
  if (/[#\\\s]/u.test(value) || !value.startsWith("https://")) return null;
  const url = URL.parse(value);
  if (!url || url.username || url.password) return null;
  if (value.includes("?")) {
    if (!allowType || !/^\?type=[a-z0-9-]+$/u.test(url.search)) return null;
    if (
      !BookingMeetingTypeIdSchema.safeParse(url.searchParams.get("type"))
        .success
    )
      return null;
  }
  // Require the parsed URL to match the input, rejecting normalized traversal.
  if (url.href.replace(/\/$/u, "") !== value.replace(/\/$/u, "")) return null;
  return url;
}

export function makeCutoverDraft(input: {
  calendlyUrl: string;
  compassUrl: string;
  placement: CutoverPlacement;
}): CutoverDraft | null {
  const old = safeBookingUrl(input.calendlyUrl);
  const next = safeBookingUrl(input.compassUrl, true);
  const nextPath = next?.pathname.match(/^\/meet\/([^/]+)\/?$/u);
  if (
    !old ||
    !calendlyOrigins.has(old.origin) ||
    !/^\/[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)?\/?$/iu.test(
      old.pathname,
    ) ||
    /^\/(d|app|api|login|settings|cancel|cancellations|reschedule|reschedulings)(?:\/|$)/iu.test(
      old.pathname,
    ) ||
    !next ||
    !compassOrigins.has(next.origin) ||
    !BookingSlugSchema.safeParse(nextPath?.[1]).success
  ) {
    return null;
  }

  return {
    calendlyUrl: old.href,
    compassUrl: next.href,
    placement: input.placement,
    guestViewChecked: false,
    switched: false,
  };
}

export function updateCutoverDraft(
  draft: CutoverDraft,
  action: CutoverAction,
): CutoverDraft {
  switch (action) {
    case "confirm-guest-view":
      return { ...draft, guestViewChecked: true };
    case "record-switch":
      return draft.guestViewChecked ? { ...draft, switched: true } : draft;
    case "record-rollback":
      return draft.switched
        ? { ...draft, switched: false, guestViewChecked: false }
        : draft;
  }
}

export function cutoverPlacementUrl(draft: CutoverDraft): string {
  return draft.switched ? draft.compassUrl : draft.calendlyUrl;
}
