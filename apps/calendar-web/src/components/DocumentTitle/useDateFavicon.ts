import { useParams } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import dayjs from "@core/util/date/dayjs";
import { ROUTE_IDS } from "@web/common/constants/routes";
import { selectTheme, useThemeStore } from "@web/settings/theme/theme.store";
import { useToday } from "@web/views/Week/hooks/useToday";
import { dateFaviconHref } from "./dateFavicon";

/**
 * Points the tab favicon at a pixel calendar showing the day in view (the Day
 * route's date, otherwise today), in the active Compass theme. index.html's
 * static favicon stays as the fallback before JS and after unmount.
 *
 * The static link is swapped for a new element rather than edited in place:
 * Safari keeps showing the first icon it loaded when only the href changes.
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
  const href = useMemo(() => dateFaviconHref(day, theme), [day, theme]);

  useEffect(() => {
    const fallback =
      document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!fallback) return;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = href.startsWith("data:image/png")
      ? "image/png"
      : "image/svg+xml";
    icon.href = href;
    fallback.replaceWith(icon);
    return () => {
      icon.replaceWith(fallback);
    };
  }, [href]);
}
