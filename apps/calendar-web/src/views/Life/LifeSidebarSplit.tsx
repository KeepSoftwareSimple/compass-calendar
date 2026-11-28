import { type ReactNode, useId, useRef, useState } from "react";
import { pageJumpAttrs } from "@web/shortcuts/page-jump/page-jump.targets";

const DEFAULT_SETTINGS_PERCENT = 60;
const MIN_SETTINGS_PERCENT = 20;
const MAX_SETTINGS_PERCENT = 75;
const STEP = 5;

export function LifeSidebarSplit({
  children,
  weekPreview,
}: {
  children: ReactNode;
  weekPreview?: ReactNode;
}) {
  const settingsId = useId();
  const [settingsPercent, setSettingsPercent] = useState(
    DEFAULT_SETTINGS_PERCENT,
  );
  const splitRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; percent: number; height: number } | null>(
    null,
  );
  const resize = (percent: number) => {
    setSettingsPercent(
      Math.min(MAX_SETTINGS_PERCENT, Math.max(MIN_SETTINGS_PERCENT, percent)),
    );
  };

  return (
    <div
      ref={splitRef}
      className="mx-5 mb-5 grid min-h-0 flex-1 text-sm"
      style={{
        gridTemplateRows: weekPreview
          ? `minmax(0, ${settingsPercent}fr) auto minmax(0, ${100 - settingsPercent}fr)`
          : "minmax(0, 1fr)",
      }}
    >
      <section
        id={settingsId}
        aria-label="Life settings"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the settings pane.
        tabIndex={0}
        className="flex flex-col gap-8 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2"
      >
        {children}
      </section>
      {weekPreview && (
        <>
          {/* biome-ignore lint/a11y/useSemanticElements: An hr cannot host the focusable window splitter. */}
          <div
            {...pageJumpAttrs("life-week-divider")}
            role="separator"
            tabIndex={0}
            aria-label="Resize week preview"
            aria-controls={settingsId}
            aria-orientation="horizontal"
            aria-valuemin={MIN_SETTINGS_PERCENT}
            aria-valuemax={MAX_SETTINGS_PERCENT}
            aria-valuenow={Math.round(settingsPercent)}
            aria-valuetext={`${Math.round(settingsPercent)}% for life settings, ${Math.round(100 - settingsPercent)}% for week preview`}
            aria-keyshortcuts="ArrowUp ArrowDown Home End Enter"
            title="Resize week preview with Up and Down arrows"
            className="group flex h-6 cursor-row-resize touch-none items-center focus:outline-none"
            onKeyDown={(event) => {
              const sizes: Record<string, number> = {
                ArrowUp: settingsPercent - STEP,
                ArrowDown: settingsPercent + STEP,
                Home: MIN_SETTINGS_PERCENT,
                End: MAX_SETTINGS_PERCENT,
                Enter: DEFAULT_SETTINGS_PERCENT,
              };
              if (!Object.hasOwn(sizes, event.key)) return;
              event.preventDefault();
              resize(sizes[event.key]);
            }}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || !splitRef.current)
                return;
              const height =
                splitRef.current.clientHeight -
                event.currentTarget.offsetHeight;
              if (height <= 0) return;
              drag.current = {
                y: event.clientY,
                percent: settingsPercent,
                height,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (
                !event.currentTarget.hasPointerCapture(event.pointerId) ||
                !drag.current
              )
                return;
              const { y, percent, height } = drag.current;
              resize(percent + ((event.clientY - y) / height) * 100);
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <div className="h-px w-full bg-border group-hover:h-0.5 group-hover:bg-text/60 group-focus-visible:h-0.5 group-focus-visible:bg-accent" />
          </div>
          {weekPreview}
        </>
      )}
    </div>
  );
}
