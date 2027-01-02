import dayjs from "@core/util/date/dayjs";

/**
 * Whole days remaining before `trialEndsAt`, for the plan badge.
 *
 * Rounded up so the final partial day still reads as "1 day left" rather than
 * "0": the trial is live until Stripe says otherwise, and a badge showing 0
 * while the app still works is a lie. Clamped at 0 for a past date, which the
 * badge treats as its last day.
 */
export function getTrialDaysLeft(
  trialEndsAt: string,
  now: dayjs.Dayjs = dayjs(),
): number {
  const end = dayjs(trialEndsAt);
  if (!end.isValid()) return 0;
  return Math.max(0, Math.ceil(end.diff(now, "day", true)));
}

/** Compact days-left text for the plan badge. */
export function formatTrialBadgeLabel(daysLeft: number): string {
  return daysLeft <= 0 ? "Last day" : `${daysLeft}d`;
}
