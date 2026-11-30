import { type Id } from "react-toastify";
import { ROOT_ROUTES } from "@web/common/constants/routes";
import { importOrReload } from "@web/common/utils/browser/missing-chunk-reload.util";
import { getToast } from "@web/common/utils/toast/toast.port";
import { inEffectiveTimeZone } from "@web/timezone/in-time-zone";
import { weekViewDateString } from "@web/views/Week/util/week-window.util";

const MEETING_WHEN_FORMAT = "ddd, MMM D, h:mm A";

export function formatHostMeetingWhen(
  slotStart: string,
  timeZone: string,
): string {
  return inEffectiveTimeZone(slotStart, timeZone).format(MEETING_WHEN_FORMAT);
}

export function dismissToastAndOpenWeekForSlot(
  toastId: Id,
  slotStart: string,
  timeZone: string,
): void {
  getToast().dismiss(toastId);
  const dateString = weekViewDateString(
    inEffectiveTimeZone(slotStart, timeZone),
  );
  void importOrReload(() => import("@web/routers")).then(({ router }) => {
    void router.navigate({
      to: ROOT_ROUTES.WEEK_DATE,
      params: { dateString },
    });
  });
}
