import { useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useMemo, useRef } from "react";
import { ROOT_ROUTES, ROUTE_IDS } from "@web/common/constants/routes";
import {
  type MonthCursor,
  monthWindow,
  pageMonthDate,
  selectMonthDate,
  stepMonthDate,
} from "@web/views/Month/month-window";

export function useMonthNavigation() {
  const navigate = useNavigate();
  const { dateString } = useParams({ from: ROUTE_IDS.MONTH_DATE });
  const cursor = useRef<MonthCursor>(selectMonthDate(dateString));
  // Refresh and Back derive the selection from the URL, not stale local state.
  if (cursor.current.dateKey !== dateString)
    cursor.current = selectMonthDate(dateString);
  const monthKey = dateString.slice(0, 7);
  const window = useMemo(() => monthWindow(`${monthKey}-01`), [monthKey]);

  const change = useCallback(
    (next: MonthCursor, replace: boolean) => {
      const alreadySelected = next.dateKey === cursor.current.dateKey;
      cursor.current = next;
      if (alreadySelected) return;
      void navigate({
        to: ROOT_ROUTES.MONTH_DATE,
        params: { dateString: next.dateKey },
        replace,
        search: (prev) => prev,
      });
    },
    [navigate],
  );
  const page = useCallback(
    (direction: -1 | 1) =>
      change(pageMonthDate(cursor.current, direction), false),
    [change],
  );
  const select = useCallback(
    (date: string) =>
      change(selectMonthDate(date), date.slice(0, 7) === monthKey),
    [change, monthKey],
  );
  const step = useCallback(
    (delta: -7 | -1 | 1 | 7) => {
      const previous = cursor.current.dateKey;
      const next = stepMonthDate(cursor.current, delta);
      change(next, next.dateKey.slice(0, 7) === previous.slice(0, 7));
    },
    [change],
  );
  return { dateString, window, page, select, step };
}
