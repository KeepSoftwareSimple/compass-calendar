export const APP_NAME = "Compass Calendar";
export const MB_50 = 50000000; // in bytes
export const MS_IN_HR = 2.7777777777778e-7;
export const PORT_DEFAULT_BACKEND = 3000;
export const PORT_DEFAULT_WEB = 9080;
export const SYNC_DEBUG = "/api/sync/debug";
export const ID_OPTIMISTIC_PREFIX = "optimistic";

/** The address every Compass surface tells a user to write to for help. */
export const SUPPORT_EMAIL = "hello@compasscalendar.com";

export enum NodeEnv {
  Development = "development",
  Staging = "staging",
  Production = "production",
  Test = "test",
}

/*
Signifies where an event originated from
*/
export enum Origin {
  COMPASS = "compass",
  GOOGLE = "google",
  GOOGLE_IMPORT = "googleimport",
  UNSURE = "unsure",
}

export const RRULE_COUNT_WEEKS = 12;
export const RRULE_COUNT_MONTHS = 3;
export const RRULE_WEEK_START = "SU";
export const GCAL_MAX_RECURRENCES = 730;

export const RRULE = {
  WEEK: `RRULE:FREQ=WEEKLY;COUNT=${RRULE_COUNT_WEEKS};INTERVAL=1;BYDAY=${RRULE_WEEK_START}`,
  WEEKS_2: `RRULE:FREQ=WEEKLY;COUNT=${RRULE_COUNT_WEEKS};INTERVAL=2;BYDAY=${RRULE_WEEK_START};WKST=${RRULE_WEEK_START}`,
  WEEKS_3: `RRULE:FREQ=WEEKLY;COUNT=${RRULE_COUNT_WEEKS};INTERVAL=3;BYDAY=${RRULE_WEEK_START};WKST=${RRULE_WEEK_START}`,
  MONTH: `RRULE:FREQ=MONTHLY;COUNT=${RRULE_COUNT_MONTHS};INTERVAL=1;WKST=${RRULE_WEEK_START}`,
};
