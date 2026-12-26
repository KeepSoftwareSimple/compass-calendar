import { type RefObject, useLayoutEffect, useState } from "react";
import { ID_MAIN } from "@web/common/constants/web.constants";
import { stackReachesSidebarFooter } from "@web/components/BottomNoticeStack/bottom-notice-stack-lift.util";

export interface BottomNoticeStackLift {
  clearsSidebarFooter: boolean;
}

const NO_LIFT: BottomNoticeStackLift = {
  clearsSidebarFooter: false,
};

/**
 * Lifts the bottom-left stack only when something actually sits under it:
 * the sidebar footer (when the stack reaches past the main column). Otherwise
 * the stack keeps the same inset from the bottom as from the left.
 */
export function useBottomNoticeStackLift(
  stackRef: RefObject<HTMLElement | null>,
  isSidebarOpen: boolean,
  enabled: boolean,
): BottomNoticeStackLift {
  const [lift, setLift] = useState<BottomNoticeStackLift>(NO_LIFT);

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!enabled || !stack) {
      setLift(NO_LIFT);
      return;
    }

    let observedMain: HTMLElement | null = null;
    let observer: ResizeObserver | null = null;

    const update = () => {
      const stackRect = stack.getBoundingClientRect();
      const span = { left: stackRect.left, right: stackRect.right };
      const main = document.getElementById(ID_MAIN);
      if (observer && main !== observedMain) {
        if (observedMain) observer.unobserve(observedMain);
        if (main) observer.observe(main);
        observedMain = main;
      }

      const clearsSidebarFooter =
        isSidebarOpen &&
        stackReachesSidebarFooter(
          span,
          main ? main.getBoundingClientRect().right : null,
        );

      setLift((prev) =>
        prev.clearsSidebarFooter === clearsSidebarFooter
          ? prev
          : { clearsSidebarFooter },
      );
    };

    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(update);
      observer.observe(stack);
    }
    update();
    window.addEventListener("resize", update);

    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [stackRef, isSidebarOpen, enabled]);

  return lift;
}
