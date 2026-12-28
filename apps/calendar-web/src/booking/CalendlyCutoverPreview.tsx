import { useState } from "react";
import {
  BOOKING_SECONDARY_BUTTON_CLASS_NAME,
  BOOKING_SELECT_CLASS_NAME,
  BOOKING_TEXT_INPUT_CLASS_NAME,
} from "@web/booking/booking-form.styles";
import {
  cutoverPlacementUrl,
  makeCutoverDraft,
  updateCutoverDraft,
} from "@web/booking/calendly-cutover.util";
import { copyText } from "@web/common/utils/clipboard/clipboard.util";

const placements = [
  ["website", "Website"],
  ["signature", "Email signature"],
  ["profile", "Profile"],
  ["template", "Email template"],
  ["automation", "Automation"],
] as const;

export function CalendlyCutoverPreview({
  initialCompassUrl = "",
}: {
  initialCompassUrl?: string;
} = {}) {
  const [calendlyUrl, setCalendlyUrl] = useState("");
  const [compassUrl, setCompassUrl] = useState(initialCompassUrl);
  const [placement, setPlacement] =
    useState<(typeof placements)[number][0]>("website");
  const [draft, setDraft] = useState<ReturnType<typeof makeCutoverDraft>>(null);
  const [feedback, setFeedback] = useState("");

  const prepare = () => {
    const next = makeCutoverDraft({ calendlyUrl, compassUrl, placement });
    if (!next) {
      setFeedback(
        "Enter a Calendly booking link and a Compass Meetings link without private details.",
      );
      return;
    }
    setDraft(next);
    setFeedback("");
  };

  return (
    <section
      aria-labelledby="calendly-cutover-heading"
      className="flex flex-col gap-2"
    >
      <h3 id="calendly-cutover-heading" className="font-medium text-sm">
        Switch one link at a time
      </h3>
      <p className="text-sm text-text-muted">
        This checklist only records what you do. Keep existing meetings and
        their cancellation and reschedule links in Calendly. Old links do not
        redirect. The draft clears when you leave these settings.
      </p>
      {!draft ? (
        <>
          <label className="flex flex-col gap-1 text-sm">
            Calendly booking link
            <input
              className={BOOKING_TEXT_INPUT_CLASS_NAME}
              type="url"
              value={calendlyUrl}
              onChange={(event) => setCalendlyUrl(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Compass Meetings link
            <input
              className={BOOKING_TEXT_INPUT_CLASS_NAME}
              type="url"
              value={compassUrl}
              onChange={(event) => setCompassUrl(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Placement to switch
            <select
              className={BOOKING_SELECT_CLASS_NAME}
              value={placement}
              onChange={(event) => {
                const option = placements.find(
                  ([value]) => value === event.target.value,
                );
                if (option) setPlacement(option[0]);
              }}
            >
              {placements.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
            type="button"
            onClick={prepare}
          >
            Prepare checklist
          </button>
        </>
      ) : (
        <>
          <p className="text-sm">
            Placement:{" "}
            {placements.find(([value]) => value === draft.placement)?.[1]}
          </p>
          {(
            [
              ["Original Calendly link", draft.calendlyUrl],
              ["New Compass link", draft.compassUrl],
            ] as const
          ).map(([label, url]) => (
            <div key={label} className="flex flex-col items-start gap-1">
              <label className="flex w-full flex-col gap-1 text-sm">
                {label}
                <input
                  className={BOOKING_TEXT_INPUT_CLASS_NAME}
                  readOnly
                  value={url}
                />
              </label>
              <button
                className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
                type="button"
                onClick={async () => {
                  const copied = await copyText(url);
                  setFeedback(
                    copied
                      ? "Link copied."
                      : "Could not copy the link. Select it above to copy it.",
                  );
                }}
              >
                Copy {label.toLowerCase()}
              </button>
            </div>
          ))}
          {!draft.guestViewChecked ? (
            <div className="space-y-2">
              <p className="text-sm">
                Open the Compass link in a signed-out browser and check that
                guests see the intended meeting. Use a free test type to avoid a
                real charge. Check your calendar and invite, then cancel the
                test.
              </p>
              <a
                className="underline"
                href={draft.compassUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open new link to preview
              </a>
              <button
                className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
                type="button"
                onClick={() =>
                  setDraft(updateCutoverDraft(draft, "confirm-guest-view"))
                }
              >
                I checked the guest view
              </button>
            </div>
          ) : draft.switched ? (
            <div className="space-y-2">
              <p className="text-sm">
                Switch recorded. To roll back, replace the Compass link at the
                selected placement with the original Calendly link above.
              </p>
              <button
                className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
                type="button"
                onClick={() => {
                  setDraft(updateCutoverDraft(draft, "record-rollback"));
                  setFeedback("Rollback recorded.");
                }}
              >
                I restored the Calendly link
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm">
                Replace the link at this one placement. Leave existing Calendly
                meetings alone.
              </p>
              <button
                className={BOOKING_SECONDARY_BUTTON_CLASS_NAME}
                type="button"
                onClick={() => {
                  setDraft(updateCutoverDraft(draft, "record-switch"));
                  setFeedback("Switch recorded.");
                }}
              >
                I replaced this link
              </button>
            </div>
          )}
          <p className="break-all text-sm text-text-muted">
            Link recorded for this placement: {cutoverPlacementUrl(draft)}
          </p>
        </>
      )}
      <p className="text-sm" role="status">
        {feedback}
      </p>
    </section>
  );
}
