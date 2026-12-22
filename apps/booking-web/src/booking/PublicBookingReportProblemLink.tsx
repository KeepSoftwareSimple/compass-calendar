import { SUPPORT_EMAIL } from "@web/auth/providers/connect.util";

const reportHref = (): string => {
  const page = typeof window === "undefined" ? "" : window.location.href;
  const params = new URLSearchParams({
    subject: "Problem with a Compass Meetings page",
    body: `Page: ${page}\n\nWhat happened:\n`,
  });
  // URLSearchParams writes spaces as "+", which mail apps show literally.
  return `mailto:${SUPPORT_EMAIL}?${params.toString().replaceAll("+", "%20")}`;
};

/** A guest's way to tell Compass a page is broken, with the page attached. */
export function PublicBookingReportProblemLink({ lead }: { lead: string }) {
  return (
    <p className="mt-3 text-sm text-text-muted">
      {lead}{" "}
      <a href={reportHref()} className="c-focus-ring rounded-xs underline">
        Report a problem
      </a>
      .
    </p>
  );
}
