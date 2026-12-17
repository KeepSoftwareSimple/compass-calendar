import { useSession } from "@web/auth/compass/session/useSession";
import { trackSignupStartedAtClick } from "@web/auth/posthog/signup-funnel";
import { MODAL_DISMISS_MS } from "@web/common/constants/motion.constants";
import { useDismissTransition } from "@web/common/hooks/useDismissTransition";
import { useAuthModal } from "@web/components/AuthModal/hooks/useAuthModal";
import { OverlayPanel } from "@web/components/OverlayPanel/OverlayPanel";
import { shortcutShowcaseActions } from "@web/components/ShortcutShowcase/showcase.store";
import { ShortcutHint } from "@web/components/Shortcuts/ShortcutHint";
import { PixelPirate } from "./PixelPirate";
import { useFlashedWelcomeShortcut } from "./useFlashedWelcomeShortcut";
import { WelcomeGuideBody } from "./WelcomeGuideBody";
import { welcomeGuideActions } from "./welcome.guide.store";

export function WelcomeGuideModal() {
  const { closing, beginDismiss } = useDismissTransition(MODAL_DISMISS_MS);
  const { authenticated } = useSession();
  const { openModal } = useAuthModal();
  const flashedKey = useFlashedWelcomeShortcut();

  const dismiss = () => {
    beginDismiss(() => welcomeGuideActions.close());
  };

  return (
    <OverlayPanel
      align="start"
      ariaLabel="Welcome to Compass Calendar"
      backdropClassName="overflow-y-auto py-8"
      closing={closing}
      onDismiss={dismiss}
      widthClassName="w-120"
    >
      <div className="flex w-full flex-col gap-6">
        <PixelPirate className="h-14 w-14 shrink-0" />
        <WelcomeGuideBody flashedKey={flashedKey}>
          {!authenticated && (
            <div className="flex flex-col items-start gap-2 rounded-lg border border-border p-3">
              <p className="text-sm text-text-muted">
                Guest events stay in this browser. Create an account when you're
                ready to connect your calendars.
              </p>
              <button
                type="button"
                onClick={() =>
                  beginDismiss(() => {
                    welcomeGuideActions.close();
                    void trackSignupStartedAtClick("calendar_guide");
                    openModal("signUp");
                  })
                }
                className="c-focus-ring rounded text-sm text-text underline underline-offset-2"
              >
                Create an account
              </button>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                beginDismiss(() => {
                  welcomeGuideActions.close();
                  shortcutShowcaseActions.replay();
                })
              }
              className="c-button c-button-secondary rounded-full px-5"
            >
              Try a practice round
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="c-button c-button-primary c-button-elevated inline-flex items-center justify-center rounded-full px-10"
            >
              Close
              <ShortcutHint className="ml-2">Esc</ShortcutHint>
            </button>
          </div>
        </WelcomeGuideBody>
      </div>
    </OverlayPanel>
  );
}
