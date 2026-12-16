/** Honeypot form field id (must stay empty). */
export const EMAIL_SIGNUP_HONEYPOT_FIELD_ID = "compass_hp";

/** Client-measured fill duration (ms via performance.now), not wall-clock sync. */
export const EMAIL_SIGNUP_FILL_MS_FIELD_ID = "compass_fill_ms";

/** Reject signups submitted faster than this (bots, double-click spam). */
export const EMAIL_SIGNUP_MIN_FORM_MS = 3_000;
