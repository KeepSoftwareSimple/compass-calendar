/** Honeypot form field id (must stay empty). */
export const EMAIL_SIGNUP_HONEYPOT_FIELD_ID = "compass_hp";

/** Client-side form open time (epoch ms) for minimum fill duration. */
export const EMAIL_SIGNUP_STARTED_AT_FIELD_ID = "compass_started_at";

/** Reject signups submitted faster than this (bots, double-click spam). */
export const EMAIL_SIGNUP_MIN_FORM_MS = 3_000;
