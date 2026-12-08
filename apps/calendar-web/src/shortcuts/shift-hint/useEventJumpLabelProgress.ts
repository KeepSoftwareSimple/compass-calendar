import { useEffect, useState } from "react";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";

/**
 * How much of `label` the user has typed, for the event jump coach. Observes
 * keys only: the jump hook in this folder still does the focusing. A wrong key
 * restarts the count (or starts it over if it is the label's first key).
 */
export function useEventJumpLabelProgress(
  label: string | null,
  enabled: boolean,
): string {
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!label || !enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.length !== 1 || isEditableKeyboardTarget(event)) return;
      const key = event.key.toLowerCase();
      setTyped((prev) => {
        const next = prev + key;
        if (label.startsWith(next)) return next;
        return label.startsWith(key) ? key : "";
      });
    };
    // Capture on window runs before the jump hook's document listener, which
    // stops propagation. Never prevent or stop the key.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [label, enabled]);

  return typed;
}
