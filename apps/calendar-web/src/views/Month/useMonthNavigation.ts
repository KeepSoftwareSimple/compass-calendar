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
  const committedDate = useRef(dateString);
  const committedCursor = useRef(cursor.current);
  const pending = useRef<{ token: symbol; target: string } | null>(null);
  committedDate.current = dateString;
  if (pending.current?.target === dateString) pending.current = null;
  // Keep the newest cursor during a burst of key presses, even while an
  // earlier URL change is still rendering. External Back/refresh uses
  // the URL when this view doesn't own an outstanding navigation.
  if (!pending.current) {
    if (cursor.current.dateKey !== dateString)
      cursor.current = selectMonthDate(dateString);
    committedCursor.current = cursor.current;
  } else if (committedCursor.current.dateKey !== dateString) {
    committedCursor.current = selectMonthDate(dateString);
  }
  const cancelPendingNavigation = useCallback(() => {
    pending.current = null;
    cursor.current = committedCursor.current;
  }, []);
  const monthKey = dateString.slice(0, 7);
  const window = useMemo(() => monthWindow(`${monthKey}-01`), [monthKey]);

  const change = useCallback(
    (next: MonthCursor, replace: boolean) => {
      const alreadySelected = next.dateKey === cursor.current.dateKey;
      cursor.current = next;
      if (alreadySelected) {
        if (!pending.current) committedCursor.current = next;
        return;
      }
      const token = Symbol("month navigation");
      pending.current = { token, target: next.dateKey };
      const finish = () => {
        if (pending.current?.token !== token) return;
        pending.current = null;
        if (committedDate.current !== next.dateKey) {
          cursor.current = selectMonthDate(committedDate.current);
        }
      };
      void navigate({
        to: ROOT_ROUTES.MONTH_DATE,
        params: { dateString: next.dateKey },
        replace,
        search: (prev) => prev,
      }).then(finish, finish);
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
  return { dateString, window, page, select, step, cancelPendingNavigation };
}
