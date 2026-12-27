import classNames from "classnames";
import { type HTMLAttributes, type ReactNode } from "react";
import { ID_SIDEBAR } from "@web/common/constants/web.constants";
import {
  selectIsEventFormOpen,
  useDraftStore,
} from "@web/events/stores/draft.store";
import {
  selectIsSidebarOpen,
  useViewStore,
} from "@web/events/stores/view.store";
import { type ShortcutOverlaySection } from "@web/shortcuts/shortcuts-overlay.types";
import { type ShortcutTipPart } from "@web/shortcuts/tips/shortcut-tips.data";
import { useIsNarrowSidebarLayout } from "./hooks/useIsNarrowSidebarLayout";
import { useLockedShortcutSections } from "./hooks/useLockedShortcutSections";
import { ShortcutsOverlay } from "./ShortcutsOverlay/ShortcutsOverlay";
import { SidebarActions } from "./SidebarActions/SidebarActions";
import { SidebarCloseButton } from "./SidebarCloseButton";
import { SidebarStatusBar } from "./SidebarStatusBar";

interface SidebarShellProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  lifeThisWeekEligible?: boolean;
  shortcutSections: ShortcutOverlaySection[];
  shortcutsViewLabel?: string;
  /** Day and Week: show Share availability in the footer icon row. */
  showShareAvailability?: boolean;
  /** A view's own hint for what it has focused; it outranks the next tip. */
  statusHint?: readonly ShortcutTipPart[];
}

export function SidebarShell({
  children,
  lifeThisWeekEligible,
  shortcutSections,
  shortcutsViewLabel,
  showShareAvailability,
  statusHint,
  ...props
}: SidebarShellProps) {
  const isNarrowLayout = useIsNarrowSidebarLayout();
  const isSidebarOpen = useViewStore(selectIsSidebarOpen);
  const isEventFormOpen = useDraftStore(selectIsEventFormOpen);
  const sections = useLockedShortcutSections(shortcutSections);
  // Day/Week keep the panel mounted for event details even when the sidebar
  // preference is closed; keep dismiss available for that case too.
  // When the event form is open, close lives in FormActionsRow (Esc / Close).
  // A second dismiss X here stacked above those actions while scrolling.
  const showSidebarClose = isNarrowLayout && isSidebarOpen && !isEventFormOpen;

  return (
    <aside
      {...props}
      aria-label="Sidebar"
      className={classNames(
        "relative flex h-full w-full min-w-0 flex-col overflow-hidden bg-surface-panel text-text",
        !isEventFormOpen && "pt-5",
      )}
      id={ID_SIDEBAR}
    >
      {showSidebarClose ? (
        <div className="flex shrink-0 items-center justify-end px-5 pb-2">
          <SidebarCloseButton />
        </div>
      ) : null}
      {children}
      <SidebarStatusBar
        lifeThisWeekEligible={lifeThisWeekEligible}
        viewHint={statusHint}
      />
      <SidebarActions
        sections={sections}
        showShareAvailability={showShareAvailability}
      />
      <ShortcutsOverlay sections={sections} viewLabel={shortcutsViewLabel} />
    </aside>
  );
}
