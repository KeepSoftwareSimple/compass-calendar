import { useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { UserApi } from "@web/api/user.api";
import lifeInWeeksSample from "@web/assets/png/sample-life-in-weeks.png";
import { useSession } from "@web/auth/compass/session/useSession";
import { UserContext } from "@web/auth/compass/user/context/UserContext";
import { track } from "@web/auth/posthog/track";
import { readHiddenCalendarIds } from "@web/calendars/calendar-visibility.storage";
import { BANNER_DISMISS_MS } from "@web/common/constants/motion.constants";
import { useDismissTransition } from "@web/common/hooks/useDismissTransition";
import { showErrorToast } from "@web/common/utils/toast/error-toast.util";
import { showReflectionConfirmationSentToast } from "@web/common/utils/toast/reflection-confirmation.toast";
import { showStatusToast } from "@web/common/utils/toast/status-toast.util";
import { NoticeCard } from "@web/components/BottomNoticeStack/NoticeCard";
import { NoticeDismissButton } from "@web/components/BottomNoticeStack/NoticeDismissButton";
import { NoticePrimaryButton } from "@web/components/BottomNoticeStack/NoticePrimaryButton";
import { useFeaturePitchKindAllowed } from "@web/components/FeaturePitch/FeaturePitchChromeContext";
import {
  DEFAULT_TRIAL_LENGTH_DAYS,
  readReflectionInviteEngagementDefaults,
  reflectionInviteEstablishedUserEligible,
} from "@web/components/FeaturePitch/feature-pitch-gate.util";
import {
  hasDismissedReflectionInvite,
  markReflectionInviteDismissed,
  shouldInviteToReflections,
} from "@web/components/ReflectionInvite/reflection-invite.util";
import { ReflectionEmailPreview } from "@web/components/Settings/ReflectionEmailPreview";
import { readShortcutShowcaseOutcome } from "@web/components/ShortcutShowcase/showcase.storage";
import { useShortcutShowcaseStore } from "@web/components/ShortcutShowcase/showcase.store";
import {
  TOAST_PRIMARY_ACTION_KEY,
  useNoticeActionShortcut,
} from "@web/shortcuts/notice-focus/useNoticeActionShortcut";
import { useAppShortcut } from "@web/shortcuts/useAppShortcut";
import { useEffectiveTimeZone } from "@web/timezone/effective-timezone.store";

export const REFLECTION_INVITE_ACCEPT_LABEL = "Send me weekly reflections";

/**
 * Invites a signed-in user to weekly reflection emails once onboarding is out
 * of the way. Someone who skipped the Block Party onboarding this visit is
 * asked on a later visit instead, while they use their calendar.
 */
type ReflectionInviteProps = {
  /** RootShell reserves this bottom-notice slot for reflections. */
  slotAllowed?: boolean;
  trialEndsAt?: string | null;
  trialLengthDays?: number;
};

export function ReflectionInvite({
  slotAllowed = true,
  trialEndsAt = null,
  trialLengthDays = DEFAULT_TRIAL_LENGTH_DAYS,
}: ReflectionInviteProps) {
  const { authenticated } = useSession();
  const account = useContext(UserContext);
  const userId = authenticated ? account?.userId : undefined;
  const isSynthetic = account?.isSynthetic ?? false;
  const timeZone = useEffectiveTimeZone();
  const pitchKindAllowed = useFeaturePitchKindAllowed("reflectionInvite");
  const skippedOnboardingThisVisit = useShortcutShowcaseStore(
    (state) =>
      state.hasSeenShowcase && readShortcutShowcaseOutcome() === "skipped",
  );
  const [dismissed, setDismissed] = useState(hasDismissedReflectionInvite);
  const [invited, setInvited] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const { closing, beginDismiss } = useDismissTransition(BANNER_DISMISS_MS);

  const establishedForPitch = reflectionInviteEstablishedUserEligible({
    ...readReflectionInviteEngagementDefaults(),
    trialEndsAt,
    trialLengthDays,
  });

  const wanted =
    slotAllowed &&
    pitchKindAllowed &&
    Boolean(userId) &&
    !isSynthetic &&
    !dismissed &&
    !skippedOnboardingThisVisit &&
    establishedForPitch;

  useEffect(() => {
    if (!wanted) return;
    let active = true;
    void UserApi.getReflectionPreferences()
      .then((response) => {
        if (active) setInvited(shouldInviteToReflections(response));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [wanted]);

  const visible = wanted && invited;

  useEffect(() => {
    if (visible) track("reflection_invite_shown");
  }, [visible]);

  const close = useCallback(() => {
    markReflectionInviteDismissed();
    beginDismiss(() => setDismissed(true));
  }, [beginDismiss]);

  const dismiss = useCallback(() => {
    track("reflection_invite_dismissed");
    close();
  }, [close]);

  const accept = useCallback(() => {
    track("reflection_invite_accepted");
    close();
    void UserApi.saveReflectionPreferences({
      enabled: true,
      timeZone,
      excludedCalendarIds: [...readHiddenCalendarIds()],
    })
      .then(({ confirmationSent }) => {
        if (confirmationSent) showReflectionConfirmationSentToast();
        else
          showStatusToast(
            "reflection-invite-accepted",
            "Weekly reflections are on. The first one arrives on Sunday.",
          );
      })
      .catch(() => {
        showErrorToast(
          "Weekly reflections could not be turned on. Try again in Settings.",
        );
      });
  }, [close, timeZone]);

  const shortcutsEnabled = visible && !closing && !previewOpen;
  useNoticeActionShortcut(TOAST_PRIMARY_ACTION_KEY, accept, {
    enabled: shortcutsEnabled,
  });
  useAppShortcut("Escape", dismiss, {
    enabled: shortcutsEnabled,
    ignoreAppLock: true,
    preventDefault: true,
  });

  if (!visible) return null;

  return (
    <>
      <NoticeCard ariaLabel="Weekly reflections" closing={closing}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-medium text-sm text-text">
            Your week, every Sunday
          </h2>
          <NoticeDismissButton onClick={dismiss} />
        </div>
        <div className="flex items-start gap-3">
          <img
            alt=""
            className="h-16 w-12 shrink-0 rounded-xs border border-border object-cover object-top"
            height={64}
            src={lifeInWeeksSample}
            width={48}
          />
          <p className="text-sm text-text-muted leading-relaxed">
            A short email with last week's highlights, memories from this week
            in past years, and a look at what's ahead.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <NoticePrimaryButton
            onClick={accept}
            shortcutKeys={TOAST_PRIMARY_ACTION_KEY}
          >
            {REFLECTION_INVITE_ACCEPT_LABEL}
          </NoticePrimaryButton>
          <button
            type="button"
            aria-haspopup="dialog"
            className="c-focus-ring text-accent text-sm underline"
            onClick={() => setPreviewOpen(true)}
          >
            See a sample
          </button>
        </div>
      </NoticeCard>
      {/* The notice stack ignores pointer events, so the preview lives outside it. */}
      {previewOpen &&
        createPortal(
          <ReflectionEmailPreview onDismiss={() => setPreviewOpen(false)} />,
          document.body,
        )}
    </>
  );
}
