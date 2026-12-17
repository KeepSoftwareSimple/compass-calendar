import { type FC } from "react";
import { STORAGE_KEYS } from "@web/common/constants/storage.constants";
import { persistentBrowserStore } from "@web/common/storage/browser-key-value.store";
import {
  DEMO_EVENTS_BANNER_SHORTCUT_KEY,
  useNoticeActionShortcut,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";

export function hasDismissedDemoEventsBanner(): boolean {
  if (!persistentBrowserStore.isAvailable()) return true;
  return (
    persistentBrowserStore.get(
      STORAGE_KEYS.HAS_DISMISSED_DEMO_EVENTS_BANNER,
    ) === "true"
  );
}

export function dismissDemoEventsBanner(): void {
  persistentBrowserStore.set(
    STORAGE_KEYS.HAS_DISMISSED_DEMO_EVENTS_BANNER,
    "true",
  );
}

interface DemoEventsBannerProps {
  onDismiss: () => void;
  onClear?: () => void;
  clearing?: boolean;
  clearFailed?: boolean;
}

export const DemoEventsBanner: FC<DemoEventsBannerProps> = ({
  onDismiss,
  onClear,
  clearing,
  clearFailed,
}) => {
  useNoticeActionShortcut(DEMO_EVENTS_BANNER_SHORTCUT_KEY, onDismiss);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-border border-b px-3 py-1.5 text-text-muted text-xs">
      <span>Sample events</span>
      {onClear && (
        <button
          type="button"
          className="c-focus-ring rounded underline underline-offset-2 hover:text-text"
          onClick={onClear}
          disabled={clearing}
        >
          {clearing ? "Clearing samples…" : "Clear samples"}
        </button>
      )}
      <button
        type="button"
        className="c-focus-ring rounded px-1 hover:text-text"
        onClick={onDismiss}
        aria-label="Dismiss sample events tip"
      >
        Dismiss
      </button>
      {clearFailed && (
        <span role="status">Couldn't clear samples. Try again.</span>
      )}
    </div>
  );
};
