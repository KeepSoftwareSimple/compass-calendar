import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import classNames from "classnames";
import { useId, useState } from "react";
import { BookingInlineEmbedCopy } from "@web/booking/BookingInlineEmbedCopy";
import { BookingOneTimeLinkButton } from "@web/booking/BookingOneTimeLinkButton";
import { BookingWebsiteButtonCopy } from "@web/booking/BookingWebsiteButtonCopy";

interface BookingShareActionsProps {
  /** The live page's URL; null while the page is off. */
  bookingUrl: string | null;
  showOneTimeLink: boolean;
}

/**
 * Ways to share the page beyond its link. The two website snippets sit
 * behind one toggle so the row stays a single line in the Settings dialog.
 */
export function BookingShareActions({
  bookingUrl,
  showOneTimeLink,
}: Readonly<BookingShareActionsProps>) {
  const [websiteOpen, setWebsiteOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {bookingUrl ? (
          <button
            aria-controls={websiteOpen ? panelId : undefined}
            aria-expanded={websiteOpen}
            className="c-button c-button-secondary gap-2 self-start"
            onClick={() => setWebsiteOpen((open) => !open)}
            type="button"
          >
            Add to your website
            <CaretDownIcon
              aria-hidden="true"
              className={classNames(
                "transition-transform",
                websiteOpen && "rotate-180",
              )}
              size={14}
            />
          </button>
        ) : null}
        {showOneTimeLink ? <BookingOneTimeLinkButton /> : null}
      </div>
      {bookingUrl && websiteOpen ? (
        <div
          className="flex flex-col gap-4 rounded-md border border-border p-3"
          id={panelId}
        >
          <div className="flex flex-col gap-2">
            <BookingInlineEmbedCopy bookingUrl={bookingUrl} />
            <p className="text-sm text-text-muted">
              Shows your meeting page on your site. Guests book without leaving
              it.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <BookingWebsiteButtonCopy bookingUrl={bookingUrl} />
            <p className="text-sm text-text-muted">
              A Book a time button that opens your meeting page in a new tab.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
