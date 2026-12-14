import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";

export function MonthDateHints({ canCreate }: { canCreate: boolean }) {
  return (
    <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1 text-text-muted text-xs">
      <span className="inline-flex items-center gap-1.5">
        <ShortcutHint>Enter</ShortcutHint>
        <ShortcutHint>Space</ShortcutHint>
        <span className="sr-only">Enter or Space: </span>
        Open day
      </span>
      {canCreate && (
        <>
          <span className="inline-flex items-center gap-1.5">
            <ShortcutHint>1130</ShortcutHint>
            <span className="sr-only">For example, 1130. </span>
            Type a time
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShortcutHint>⇧ C</ShortcutHint>
            <span className="sr-only">Shift+C: </span>
            Create all-day
          </span>
        </>
      )}
    </div>
  );
}
