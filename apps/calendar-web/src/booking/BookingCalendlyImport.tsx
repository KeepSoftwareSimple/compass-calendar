import { useState } from "react";
import { type AdminPutBookingPageInput } from "@core/types/booking.contracts";
import { BookingApi } from "@web/api/booking.api";
import { getApiErrorMessage, getErrorStatus } from "@web/api/util/api.util";
import { track } from "@web/auth/posthog/track";
import { BOOKING_TEXT_INPUT_CLASS_NAME } from "@web/booking/booking-form.styles";
import { calendlyImportPatch } from "@web/booking/calendly-import.util";
import { BusyLabel } from "@web/components/InlineSpinner/BusyLabel";

const isCalendlyLink = (value: string): boolean => /calendly\.com/i.test(value);

type Props = Readonly<{
  form: Pick<AdminPutBookingPageInput, "durationMinutes" | "meetingTypes">;
  onChange: (patch: Partial<AdminPutBookingPageInput>) => void;
  /** Signed-in hosts can paste a token instead, to bring hours too. */
  allowToken: boolean;
}>;

/**
 * Fills the Meeting form from Calendly. A public page link brings the
 * meeting types; a signed-in host's token also brings hours and buffers.
 * Either goes to the API for one read and is cleared here; the host saves
 * as usual.
 */
export function BookingCalendlyImport({ form, onChange, allowToken }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string[]>([]);

  const close = () => {
    setIsOpen(false);
    setInput("");
    setError(null);
  };

  const runImport = async () => {
    const value = input.trim();
    if (value === "") {
      setError("Paste your Calendly link first.");
      return;
    }
    const source = isCalendlyLink(value) ? "link" : "token";
    if (source === "token" && !allowToken) {
      setError("Paste your Calendly page link, like calendly.com/yourname.");
      return;
    }
    setIsPending(true);
    setError(null);
    try {
      const result =
        source === "link"
          ? await BookingApi.importCalendlyLink(value)
          : await BookingApi.importCalendly(value);
      const { patch, summary: lines } = calendlyImportPatch(form, result);
      onChange(patch);
      setSummary(
        result.weeklyAvailability.length > 0
          ? [
              ...lines,
              "Date-specific hours and days off don’t carry over. Add days off in Time off and compare each meeting type’s hours before sharing.",
            ]
          : lines,
      );
      close();
      track("calendly_import_completed", {
        source,
        meeting_types: result.meetingTypes.length,
        has_hours: result.weeklyAvailability.length > 0,
      });
    } catch (e) {
      // No status means the response itself could not be read here.
      track("calendly_import_failed", {
        source,
        status: getErrorStatus(e) ?? 0,
      });
      setError(
        getApiErrorMessage(e) ?? "Could not import from Calendly. Try again.",
      );
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section aria-label="Import from Calendly" className="flex flex-col gap-2">
      {isOpen ? (
        <div className="flex flex-col gap-2 rounded-md border border-border p-3">
          <p className="text-sm text-text-muted">
            Paste your Calendly link, like calendly.com/yourname, and your
            meeting types and lengths come over.
            {allowToken
              ? " To bring your weekly hours and buffers too, paste a personal access token instead. In Calendly, open Integrations, then API and webhooks. Compass uses it once and doesn't save it."
              : null}
          </p>
          <label className="flex flex-col gap-1 text-sm">
            Your Calendly link
            <input
              autoCapitalize="off"
              autoComplete="off"
              className={BOOKING_TEXT_INPUT_CLASS_NAME}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void runImport();
                }
              }}
              placeholder="calendly.com/yourname"
              spellCheck={false}
              type="text"
              value={input}
            />
          </label>
          {error ? (
            <p className="font-medium text-sm text-text" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <button
              className="c-button c-button-primary"
              disabled={isPending}
              onClick={() => void runImport()}
              type="button"
            >
              <BusyLabel busy={isPending}>
                {isPending ? "Importing…" : "Import"}
              </BusyLabel>
            </button>
            <button
              className="c-button c-button-secondary"
              disabled={isPending}
              onClick={close}
              type="button"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          className="c-button c-button-secondary self-start"
          onClick={() => {
            setSummary([]);
            setIsOpen(true);
          }}
          type="button"
        >
          Import from Calendly
        </button>
      )}
      <div className="flex flex-col gap-1 text-sm" role="status">
        {summary.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {summary.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm">
          <h3 className="font-medium">Before you replace a Calendly link</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Review your types, hours and location, then save.</li>
            <li>
              Paste your Compass booking link into a private browser window.
              Check that a day off has no times and book an open slot using an
              email address you can check.
            </li>
            <li>
              Check the confirmation and your calendar, then cancel the test.
              Replace one link first. Keep Calendly for existing appointments.
            </li>
          </ol>
        </div>
      ) : null}
    </section>
  );
}
