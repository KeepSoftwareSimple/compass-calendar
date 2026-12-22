import { type ReactNode } from "react";
import { InlineSpinner } from "@web/components/InlineSpinner/InlineSpinner";

/**
 * A button's label with a small spinner in front while its request runs, so
 * the press reads as taken instead of a button that only went grey.
 * Decorative: the button's own aria-busy and label carry the state.
 */
export function BusyLabel({
  busy,
  children,
}: {
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {busy ? <InlineSpinner ring="current" size="sm" /> : null}
      {children}
    </span>
  );
}
