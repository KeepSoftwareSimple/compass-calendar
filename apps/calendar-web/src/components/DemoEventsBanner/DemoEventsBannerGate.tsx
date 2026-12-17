import { useQueryClient } from "@tanstack/react-query";
import { type FC, useCallback, useState } from "react";
import {
  DemoEventsBanner,
  dismissDemoEventsBanner,
  hasDismissedDemoEventsBanner,
} from "@web/components/DemoEventsBanner/DemoEventsBanner";
import {
  selectWelcomeFirstVisitOpen,
  useWelcomeGuideStore,
} from "@web/components/WelcomeModal/welcome.guide.store";
import { shouldDeferDemoEventsBannerForWelcome } from "@web/components/WelcomeModal/welcome.modal.util";
import {
  clearDemoEvents,
  type DemoEventsRange,
} from "@web/events/demo-events.util";
import { useDemoEventsPresent } from "@web/events/hooks/useDemoEventsPresent";

interface DemoEventsBannerGateProps {
  /** Visible calendar range; banner only shows when sample events overlap it. */
  range: DemoEventsRange;
}

export const DemoEventsBannerGate: FC<DemoEventsBannerGateProps> = ({
  range,
}) => {
  const queryClient = useQueryClient();
  const [clearing, setClearing] = useState(false);
  const [clearFailed, setClearFailed] = useState(false);
  const hasDemoEvents = useDemoEventsPresent(range);
  const [dismissed, setDismissed] = useState(hasDismissedDemoEventsBanner);
  const isFirstVisitWelcomeOpen = useWelcomeGuideStore(
    selectWelcomeFirstVisitOpen,
  );
  const deferForWelcome = shouldDeferDemoEventsBannerForWelcome(
    isFirstVisitWelcomeOpen,
  );

  const handleDismiss = useCallback(() => {
    dismissDemoEventsBanner();
    setDismissed(true);
  }, []);

  const handleClear = async () => {
    if (clearing) return;
    setClearing(true);
    setClearFailed(false);
    try {
      await clearDemoEvents(queryClient);
    } catch {
      setClearFailed(true);
    } finally {
      setClearing(false);
    }
  };

  if (!hasDemoEvents || dismissed || deferForWelcome) {
    return null;
  }

  return (
    <DemoEventsBanner
      onDismiss={handleDismiss}
      onClear={handleClear}
      clearing={clearing}
      clearFailed={clearFailed}
    />
  );
};
