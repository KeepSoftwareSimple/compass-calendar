import lifeInWeeksSample from "@web/assets/png/sample-life-in-weeks.png";
import {
  OverlayPanel,
  OverlayPanelActionButton,
} from "@web/components/OverlayPanel/OverlayPanel";

export function ReflectionEmailPreview({
  onDismiss,
}: {
  onDismiss: () => void;
}) {
  return (
    <OverlayPanel
      title="Sample weekly review email"
      titleAction={
        <OverlayPanelActionButton
          className="shrink-0"
          onClick={onDismiss}
          shortcut="Esc"
          variant="ghost"
        >
          Close
        </OverlayPanelActionButton>
      }
      onDismiss={onDismiss}
      onKeyDown={(event) => {
        // Leave paging to the browser while the preview owns focus.
        if (event.key === "PageUp" || event.key === "PageDown") {
          event.stopPropagation();
        }
      }}
      align="start"
      widthClassName="w-xl"
      bodyPaddingClassName="p-4 sm:p-8"
      scrollChildrenOnly
    >
      <article
        aria-label="Email message"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to focus the message to scroll it.
        tabIndex={0}
        className="mt-4 min-h-0 w-full overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface text-sm text-text focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2"
      >
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-border border-b p-4 sm:px-6">
          <dt className="text-text-muted">Subject</dt>
          <dd className="font-semibold">Your weekly review (25)</dd>
          <dt className="text-text-muted">From</dt>
          <dd>
            <span className="font-medium">Tyler from Compass</span>
            <br />
            <span className="wrap-anywhere text-text-muted">
              hello@mail.compasscalendar.com
            </span>
          </dd>
        </dl>
        <div className="space-y-4 p-4 sm:px-6">
          <div>
            <h3 className="font-semibold">Your past week, Jun 15-21</h3>
            <p>Thu, Jun 18 at 6:00 pm: Pottery class</p>
          </div>
          <div>
            <h3 className="font-semibold">Next week, Jun 22-28</h3>
            <p>Tue, Jun 23 at 9:00 am: Coffee with Sam</p>
          </div>
          <div>
            <h3 className="font-semibold">This time in your life</h3>
            <p>2024: First camping trip with Maya</p>
          </div>
          <div>
            <h3 className="font-semibold">Your life in weeks</h3>
            <p>39% done (79-year average)</p>
          </div>
          <img
            alt="Example Life in Weeks grid showing elapsed and remaining weeks"
            className="block h-auto w-full rounded border border-border"
            height={1200}
            src={lifeInWeeksSample}
            width={902}
          />
        </div>
      </article>
    </OverlayPanel>
  );
}
