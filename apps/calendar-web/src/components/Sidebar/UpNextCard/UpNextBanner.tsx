import { type FC, useState } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import dayjs from "@core/util/date/dayjs";
import { BANNER_DISMISS_MS } from "@web/common/constants/motion.constants";
import { useDismissTransition } from "@web/common/hooks/useDismissTransition";
import { NoticeCard } from "@web/components/BottomNoticeStack/NoticeCard";
import { NoticeDismissButton } from "@web/components/BottomNoticeStack/NoticeDismissButton";
import { NoticePrimaryButton } from "@web/components/BottomNoticeStack/NoticePrimaryButton";
import { TooltipWrapper } from "@web/components/Tooltip/TooltipWrapper";
import { useAppShortcutUp } from "@web/shortcuts/useAppShortcut";
import { formatEventStatus } from "./UpNextCard";
import { UP_NEXT_IMMINENT_MINUTES, useUpNextEvent } from "./useUpNextEvent";
import { useUpNextOsNotification } from "./useUpNextOsNotification";

/**
 * Bottom notice card for the next timed event when it is about to start or in
 * progress. N opens details; V joins when a conference URL exists.
 *
 * `hidden` keeps the shortcuts, availability and OS notification running
 * while another notice card has the user's attention, so only one prompt
 * shows at a time.
 */
export const UpNextBanner: FC<{ hidden?: boolean }> = ({ hidden = false }) => {
  const { now, openEventDetails, upNext, conferenceUrl, isCurrentEvent } =
    useUpNextEvent();
  const [dismissedId, setDismissedId] = useState<string | undefined>(undefined);
  const { closing, beginDismiss } = useDismissTransition(BANNER_DISMISS_MS);

  const isWithinWindow =
    Boolean(upNext) &&
    (isCurrentEvent ||
      dayjs(upNext?.startDate).diff(now, "minute", true) <=
        UP_NEXT_IMMINENT_MINUTES);
  const isVisible = isWithinWindow && upNext?._id !== dismissedId;
  const isShown = isVisible && !hidden;

  useUpNextOsNotification(
    upNext?._id
      ? {
          _id: upNext._id,
          title: upNext.title,
          startDate: upNext.startDate,
        }
      : undefined,
    isVisible,
  );

  const openConference = () =>
    window.open(conferenceUrl, "_blank", "noopener,noreferrer");

  const dismiss = () => {
    beginDismiss(() => setDismissedId(upNext?._id));
  };

  const upNextShortcuts = APP_SHORTCUT_BINDINGS;
  useAppShortcutUp(
    upNextShortcuts.navUpNext.hotkey,
    () => openEventDetails("keyboardEdit"),
    { shortcutId: "nav-up-next" },
  );
  useAppShortcutUp(upNextShortcuts.navJoinMeeting.hotkey, openConference, {
    enabled: Boolean(conferenceUrl),
    shortcutId: "nav-join-meeting",
  });
  useAppShortcutUp("Escape", dismiss, { enabled: isShown });

  if (!isShown || !upNext) {
    return null;
  }

  const countdown = formatEventStatus(
    dayjs(upNext.startDate),
    dayjs(upNext.endDate),
    now,
    isCurrentEvent,
  );

  return (
    <NoticeCard
      ariaLabel="Up Next"
      aria-atomic="true"
      closing={closing}
      data-up-next-banner=""
      role="status"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 text-sm">
          <div className="text-text-muted text-xs">{countdown}</div>
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full bg-accent"
            />
            <span className="truncate font-medium">{upNext.title}</span>
          </div>
        </div>
        <TooltipWrapper description="Dismiss banner" shortcut="Esc">
          <NoticeDismissButton onClick={dismiss} />
        </TooltipWrapper>
      </div>
      <TooltipWrapper
        description={conferenceUrl ? "Join meeting" : "Open Up Next event"}
        shortcut={conferenceUrl ? "V" : "N"}
        shortcutId={conferenceUrl ? "nav-join-meeting" : "nav-up-next"}
      >
        <NoticePrimaryButton
          onClick={
            conferenceUrl ? openConference : () => openEventDetails("gridClick")
          }
          shortcutKeys={conferenceUrl ? "V" : "N"}
        >
          {conferenceUrl ? "Join" : "Open"}
        </NoticePrimaryButton>
      </TooltipWrapper>
    </NoticeCard>
  );
};
