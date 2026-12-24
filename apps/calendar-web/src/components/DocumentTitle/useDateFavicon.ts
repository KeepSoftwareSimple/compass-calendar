import { useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import dayjs from "@core/util/date/dayjs";
import { ROUTE_IDS } from "@web/common/constants/routes";
import { selectTheme, useThemeStore } from "@web/settings/theme/theme.store";
import { useToday } from "@web/views/Week/hooks/useToday";
import { dateFaviconHref } from "./dateFavicon";

/**
 * Points the tab favicon at a pixel calendar showing the day in view (the Day
 * route's date, otherwise today), in the active Compass theme. index.html's
 * static favicon stays as the fallback before JS and after unmount.
 */
export function useDateFavicon() {
  const { today } = useToday();
  const theme = useThemeStore(selectTheme);
  const dayParams = useParams({
    from: ROUTE_IDS.DAY_DATE,
    shouldThrow: false,
  });

  const day = dayParams?.dateString
    ? dayjs(dayParams.dateString, dayjs.DateFormat.YEAR_MONTH_DAY_FORMAT).date()
    : today.date();
  const href = dateFaviconHref(day, theme);

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const fallback = link.getAttribute("href");
    link.setAttribute("href", href);
    return () => {
      if (fallback) link.setAttribute("href", fallback);
    };
  }, [href]);
}
