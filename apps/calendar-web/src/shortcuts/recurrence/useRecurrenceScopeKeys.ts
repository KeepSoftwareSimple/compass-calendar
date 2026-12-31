import { useEffect } from "react";
import { isEditableKeyboardTarget } from "@web/common/utils/form/form.util";
import {
  recurrenceScopeOpportunityActions,
  useRecurrenceScopeOpportunityStore,
} from "@web/events/recurrence/recurrence-scope-opportunity.store";
import { recurrenceScopeForToastDigit } from "@web/events/recurrence/recurrence-scope-toast-digit";
import { isAppLocked } from "@web/shortcuts/app-lock";
import { runOnRelease } from "@web/shortcuts/release-to-run";
import { isEditSequenceArmed } from "@web/shortcuts/useEditSequenceShortcut";

/**
 * Capture-phase key listeners for the recurrence scope toast: pressing a digit
 * lights its hint and releasing it promotes a ready ask (Escape or another key
 * first cancels), and releasing Shift settles a deferred one (keyboard nudges
 * hold Shift, so the ask waits for the burst to end). Lives under `shortcuts/` so
 * new bindings stay on useAppShortcut or the shortcut engines.
 */
export function useRecurrenceScopeKeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const current = useRecurrenceScopeOpportunityStore.getState().opportunity;
      if (current?.status !== "ready") return;
      if (
        event.isComposing ||
        isAppLocked() ||
        isEditableKeyboardTarget(event) ||
        isEditSequenceArmed()
      ) {
        return;
      }

      const scope = recurrenceScopeForToastDigit(event);
      if (!scope) return;

      event.preventDefault();
      event.stopPropagation();
      const id = current.id;
      runOnRelease(event, () => {
        const latest =
          useRecurrenceScopeOpportunityStore.getState().opportunity;
        // The toast may have closed or moved on while the key was held.
        if (latest?.id !== id || latest.status !== "ready") return;
        recurrenceScopeOpportunityActions.requestPromotion(id, scope);
      });
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Shift") return;
      recurrenceScopeOpportunityActions.settle();
    };

    // A keyup lost to a focus change (window switch mid-burst) must not strand
    // the ask as pending forever.
    const onBlur = () => recurrenceScopeOpportunityActions.settle();

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
}
