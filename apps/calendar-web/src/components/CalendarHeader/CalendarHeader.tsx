import { ShareNetworkIcon } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { type FC, type ReactNode } from "react";
import { REGISTRY_RUNTIME_KEY_SOURCES } from "@core/shortcuts/app-shortcut-bindings";
import { useSession } from "@web/auth/compass/session/useSession";
import {
  availabilityActions,
  selectIsPickingAvailability,
  useAvailabilityStore,
} from "@web/availability/availability.store";
import { startPickingAvailability } from "@web/availability/copy-availability";
import { ArrowButton } from "@web/components/Button/ArrowButton";
import { SelectView } from "@web/components/SelectView/SelectView";
import { SidebarToggleButton } from "@web/components/Sidebar/SidebarToggleButton";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { welcomeGuideActions } from "@web/components/WelcomeModal/welcome.guide.store";
import { selectGridDraft, useDraftStore } from "@web/events/stores/draft.store";

interface Props {
  /** Left-aligned heading text (e.g. "June 2026" or "Wednesday, July 1"). */
  label: string;
  onPrev?: () => void;
  onNext?: () => void;
  onToday?: () => void;
  /** Day view: allow the title to pulse with the now-cue teach animation. */
  emphasizeDayLabel?: boolean;
  showNavigation?: boolean;
  navigationDisabled?: boolean;
  /** Accessible + tooltip label for the previous arrow, e.g. "Previous week". */
  prevLabel?: string;
  /** Accessible + tooltip label for the next arrow, e.g. "Next week". */
  nextLabel?: string;
  /** Quiet keyboard hints shown beside the title, inside the header row. */
  hints?: ReactNode;
  view?: "day" | "week" | "month" | "life";
}

/**
 * Shared header for calendar views: a left-aligned cluster for
 * navigation and orientation (prev/next, then the view switcher) so the
 * arrows sit at a fixed position regardless of the title's width, and a
 * right-aligned sidebar toggle.
 * "Getting started" shows only to guests: signed-in people are past the
 * front door, and the guide stays in the command palette for them.
 * Owns the heading markup, sidebar-toggle state, and the control layout so both
 * views stay consistent without re-wiring these concerns per caller.
 */
export const CalendarHeader: FC<Props> = ({
  label,
  onPrev,
  onNext,
  onToday,
  emphasizeDayLabel = false,
  prevLabel = "Previous",
  nextLabel = "Next",
  showNavigation = true,
  navigationDisabled = false,
  hints,
  view = "week",
}) => {
  const prevId = view === "life" ? "nav-life-prev" : "nav-previous";
  const nextId = view === "life" ? "nav-life-next" : "nav-next";
  const { authenticated } = useSession();
  const isPicking = useAvailabilityStore(selectIsPickingAvailability);
  const gridDraft = useDraftStore(selectGridDraft);
  const supportsAvailability = view === "day" || view === "week";
  const showGettingStarted =
    !authenticated && (view === "day" || view === "week");
  return (
    <header className="flex h-12 w-full shrink-0 items-center gap-3 text-text-muted">
      {/* min-w-0 lets the title cluster shrink so the sidebar toggle stays in
          layout. Avoid overflow-hidden here — SelectView's menu is absolutely
          positioned inside this cluster and must paint below the header. */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {showNavigation && onPrev && onNext && (
          <div className="flex items-center gap-3">
            <TooltipWrapper
              description={prevLabel}
              shortcut={[...REGISTRY_RUNTIME_KEY_SOURCES[prevId]!]}
              shortcutId={prevId}
            >
              <ArrowButton
                disabled={navigationDisabled}
                direction="left"
                label={prevLabel}
                onClick={onPrev}
              />
            </TooltipWrapper>
            <TooltipWrapper
              description={nextLabel}
              shortcut={[...REGISTRY_RUNTIME_KEY_SOURCES[nextId]!]}
              shortcutId={nextId}
            >
              <ArrowButton
                disabled={navigationDisabled}
                direction="right"
                label={nextLabel}
                onClick={onNext}
              />
            </TooltipWrapper>
          </div>
        )}
        <SelectView
          emphasizeDayLabel={emphasizeDayLabel}
          label={label}
          onToday={onToday}
        />
      </div>

      {hints}
      {supportsAvailability && (
        <TooltipWrapper
          description="Share availability"
          shortcut="A"
          shortcutId="other-share-availability"
          disabled={gridDraft !== null}
          onClick={() =>
            isPicking
              ? availabilityActions.stop()
              : startPickingAvailability("header")
          }
        >
          <button
            aria-label="Share availability"
            aria-pressed={isPicking}
            className="c-focus-ring flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs hover:text-text disabled:opacity-50"
            disabled={gridDraft !== null}
            type="button"
          >
            <ShareNetworkIcon
              aria-hidden
              size={18}
              weight={isPicking ? "fill" : "regular"}
            />
            <span className="hidden xl:inline">Share availability</span>
          </button>
        </TooltipWrapper>
      )}
      {showGettingStarted && (
        <button
          type="button"
          onClick={welcomeGuideActions.open}
          className="c-focus-ring shrink-0 rounded px-2 py-1 text-text-muted text-xs hover:text-text"
        >
          Getting started
        </button>
      )}
      <div className="z-2 flex shrink-0 items-center pr-5">
        <SidebarToggleButton />
      </div>
    </header>
  );
};
