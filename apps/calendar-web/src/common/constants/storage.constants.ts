/**
 * Every browser-storage key the web app owns, in one place.
 *
 * The `compass.` prefix is load-bearing, not cosmetic: sign-out clears storage
 * by matching it (browser.cleanup.util.ts), so the `satisfies` below rejects an
 * unprefixed key at compile time. `StorageKey` and the key names are both
 * derived from this object, so adding a key means editing one line.
 */
export const STORAGE_KEYS = {
  AUTH: "compass.auth",
  HAS_SEEN_WELCOME: "compass.onboarding.has-seen-welcome",
  /** Session guard for welcome intro funnel events (modal shown, step 1). */
  WELCOME_INTRO_ANALYTICS_SESSION:
    "compass.onboarding.welcome-intro-analytics-session",
  /** JSON array of welcome step ids viewed this tab session. */
  WELCOME_STEPS_VIEWED_SESSION:
    "compass.onboarding.welcome-steps-viewed-session",
  HAS_SEEN_LIFE_VIEW_INTRO: "compass.onboarding.has-seen-life-view-intro",
  WELCOME_EXIT: "compass.onboarding.welcome-exit",
  /** "true" once the user closed the weekly reflection invite card. */
  REFLECTION_INVITE_DISMISSED: "compass.onboarding.reflection-invite-dismissed",
  HAS_SEEN_ANONYMOUS_SAVE_TOAST:
    "compass.onboarding.has-seen-anonymous-save-toast",
  ANONYMOUS_CALENDAR_WRITE_COUNT:
    "compass.onboarding.anonymous-calendar-write-count",
  ANONYMOUS_SHORTCUT_ENGAGEMENT_COUNT:
    "compass.onboarding.anonymous-shortcut-engagement-count",
  HAS_DISMISSED_LOCAL_MODE_CONNECT_PROMPT:
    "compass.onboarding.has-dismissed-local-mode-connect-prompt",
  HAS_DISMISSED_DEMO_EVENTS_BANNER:
    "compass.onboarding.has-dismissed-demo-events-banner",
  HAS_DISMISSED_TASKS_REMOVAL_NOTICE:
    "compass.onboarding.has-dismissed-tasks-removal-notice",
  // Set when the host dismisses the sidebar meeting-page nudge. Device-local;
  // turning the page on hides the card everywhere without this key.
  HAS_DISMISSED_MEETING_PAGE_NUDGE:
    "compass.onboarding.has-dismissed-meeting-page-nudge",
  // Anonymous meeting-page setup draft from the public /meet footer CTA.
  GUEST_MEETING_SETUP_DRAFT: "compass.booking.guest-meeting-setup-draft",
  GUEST_MEETING_SETUP_STEP: "compass.booking.guest-meeting-setup-step",
  // The guest has reached the final review step of this draft.
  GUEST_MEETING_SETUP_READY_TO_PUBLISH:
    "compass.booking.guest-meeting-setup-ready-to-publish",
  // Paid-intent entry for the current guest draft; UX copy only, never billing.
  GUEST_MEETING_SETUP_PAID_INTENT:
    "compass.booking.guest-meeting-setup-paid-intent",
  // Migration intent only; never stores the Calendly link or token.
  GUEST_MEETING_SETUP_CALENDLY_INTENT:
    "compass.booking.guest-meeting-setup-calendly-intent",
  // Stable id for guest setup slug suggestions on this browser.
  GUEST_MEETING_SETUP_SLUG_SEED: "compass.booking.guest-setup-slug-seed",
  // Latest ad click id (gclid, fbclid...) so later conversions carry it.
  AD_CLICK: "compass.analytics.ad-click",
  // Last identified account; never transfer the previous account's ad click.
  AD_CLICK_OWNER: "compass.analytics.ad-click-owner",
  // A friend's referral code from a `?ref=` link, until the account claims it.
  REFERRAL: "compass.referral.code",
  // Allowlisted landing-page source across this tab's auth redirects.
  CALENDAR_ONBOARDING_SOURCE: "compass.onboarding.calendar-source",
  // Practice outcome lives here; only explicit actions open the game.
  HAS_SEEN_SHORTCUT_SHOWCASE: "compass.onboarding.has-seen-shortcut-showcase",
  SHORTCUT_SHOWCASE_OUTCOME: "compass.onboarding.shortcut-showcase-outcome",
  // Legacy progress marker, never used to open practice automatically.
  SHORTCUT_SHOWCASE_STEP: "compass.onboarding.shortcut-showcase-step",
  // "completed" | "dismissed": the first-event prompt's terminal state.
  // Absent means it is still live (or never shown).
  FIRST_EVENT_DONE: "compass.onboarding.first-event-done",
  // Set when a signed-in user dismisses the connect-calendar onboarding step.
  // Holds an epoch-ms timestamp. Older browsers hold the literal "true" from
  // when dismissing was permanent; the reader treats that as a lapsed snooze.
  CONNECT_CALENDAR_PROMPT_SNOOZED_AT:
    "compass.onboarding.has-dismissed-connect-calendar-prompt",
  SHORTCUT_TIPS_MUTED: "compass.shortcuts.tips-muted",
  // Demonstrated sidebar shortcut-tip ids (JSON). Device-local; an unknown
  // id is skipped on read, not an error.
  SHORTCUT_TIPS_DEMONSTRATED: "compass.shortcuts.tips-demonstrated",
  /** Hint keycap groups celebrated on first use (JSON string array). */
  SHORTCUT_HINT_FIRST_USED: "compass.shortcuts.hint-first-used",
  // Privacy-safe, device-local shortcut counters and timestamps used to rank
  // eligible sidebar tips without a network read.
  SHORTCUT_PERSONALIZATION: "compass.shortcuts.personalization",
  SHORTCUT_LEVEL_HIDDEN: "compass.shortcuts.level-hidden",
  // The last shortcut level this browser was celebrated for, so a returning
  // user with existing history is not congratulated for a level they already
  // had.
  SHORTCUT_LEVEL_CELEBRATED: "compass.shortcuts.level-celebrated",
  LIFE_PREFERENCES: "compass.life.preferences",
  SIDEBAR_WIDTH: "compass.sidebar.width",
  SIDEBAR_OPEN: "compass.view.sidebar-open",
  // Present as "true" once the user expands a busy all-day row; absent means
  // collapsed (the Google Calendar default for many all-day events).
  ALL_DAY_ROW_EXPANDED: "compass.view.allday-row-expanded",
  THEME: "compass.theme",
  // S39 A2: client-owned calendar visibility (default visible). Device-local,
  // matching other compass.* prefs — not synced across browsers.
  HIDDEN_CALENDAR_IDS: "compass.calendars.hidden-ids",
  // Client-owned, device-local, anonymous fallback only. Signed-in users
  // persist hidden event ids on the server.
  HIDDEN_EVENT_IDS: "compass.events.hidden-ids",
  // Which calendar new events are created on. Device-local like the rest;
  // an unknown or stale id falls back to the derived default.
  DEFAULT_CALENDAR_ID: "compass.calendars.default-id",
  // Which accounts' calendar rows are collapsed in the sidebar. Device-local;
  // an unknown or stale key falls back to expanded (default).
  COLLAPSED_ACCOUNTS: "compass.calendars.collapsed-accounts",
  // Recently-used command palette item ids, most recent first. Device-local;
  // an id that no longer resolves to a visible item is skipped, not an error.
  RECENT_COMMANDS: "compass.commands.recent",
  // Pinned calendar timezone. Absent means Auto (follow the browser).
  DEFAULT_TIMEZONE: "compass.timezone.default",
  // Secondary time-travel zone. Absent means the extra hour column is off.
  TIME_TRAVEL_TIMEZONE: "compass.timezone.time-travel",
  // Browser IANA id the pin-mismatch banner is snoozed for. Absent means the
  // banner can show. It returns when the browser zone no longer matches.
  TIMEZONE_MISMATCH_SNOOZED_BROWSER:
    "compass.timezone.mismatch-snoozed-browser",
  // Device-local opt-in for upcoming-event browser notifications. Only ever
  // written "true" right after the browser grants permission, so a stale flag
  // can never outlive a revoked grant (the permission is re-read on load).
  NOTIFICATIONS_ENABLED: "compass.notifications.enabled",
  // One-time dismiss for the blocked-permission banner on this browser.
  NOTIFICATIONS_BLOCKED_BANNER_DISMISSED:
    "compass.notifications.blocked-banner-dismissed",
  // The X on the keyboard hint turns tips off for this browser.
  POINTER_HINT_DISMISSED_PERMANENTLY:
    "compass.pointer-hint.dismissed-permanently",
  // "true" once the user opened a clicked event by typing its jump label.
  EVENT_JUMP_COACH_LEARNED: "compass.shortcuts.event-jump-coach-learned",
  // "true" once the user moved one repeat with Mod held. Hides the hint in
  // the "Apply to series?" toast for good on this browser.
  MOD_MOVE_THIS_ONLY_LEARNED: "compass.shortcuts.mod-move-this-only-learned",
  /** Session-only dismiss for the awaiting_checkout explore banner. */
  AWAITING_CHECKOUT_BANNER_DISMISSED:
    "compass.billing.awaiting-checkout-banner-dismissed-session",
  // "true" once this browser last saw a running trial. Only sizes the palette's
  // placeholder rows while the plan loads; never gates access.
  LAST_SEEN_TRIALING: "compass.billing.last-seen-trialing",
  // The signed-in user's calendar list and current week, shown at once on the
  // next load while fresh data arrives. Removed on sign-out.
  LAST_SEEN_WEEK: "compass.calendar.last-seen-week",
  // Pixel height of the sidebar calendar list body, so its loading skeleton
  // matches and the notices below it stay put.
  CALENDAR_LIST_HEIGHT: "compass.calendars.list-height",
  /** JSON array of app semver strings whose update toast was shown or dismissed. */
  APP_UPDATE_NOTICE_HANDLED_VERSIONS:
    "compass.app-update.notice-handled-versions",
  /** Epoch ms when the update toast last showed, to cap it at once a day. */
  APP_UPDATE_TOAST_LAST_SHOWN_AT: "compass.app-update.toast-last-shown-at",
} as const satisfies Record<string, `compass.${string}`>;
