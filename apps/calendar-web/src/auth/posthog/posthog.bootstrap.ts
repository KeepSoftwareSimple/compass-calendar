import { type PostHog } from "posthog-js";
// Bundle the error handlers instead of letting the SDK fetch them after init.
// Fetched lazily, they arrive only after the app has started booting, so any
// error thrown in that window (the boot failures `initPosthog` runs early to
// catch) was never reported.
import "posthog-js/dist/exception-autocapture";
import { isNonHumanUserAgent } from "@core/analytics/posthog-audience.util";
import {
  AD_CLICK_PROPERTY_KEYS,
  captureAdClickProperties,
  filterAdClickTelemetry,
  hasAdClickParam,
  stripChatgptReferenceFromAddress,
  withdrawChatgptMeasurement,
} from "@web/auth/posthog/ad-click.util";
import * as posthogUtil from "@web/auth/posthog/posthog.util";
import {
  filterPosthogAudience,
  posthogInternalOrTestUserRegistration,
  shouldRegisterInternalOrTestUserFromBrowser,
} from "@web/auth/posthog/posthog-audience-filter.util";
import { filterPosthogBookingTelemetry } from "@web/auth/posthog/posthog-booking-filter.util";
import { CALENDAR_GRID_DEAD_CLICK_IGNORE_SELECTORS } from "@web/auth/posthog/posthog-calendar-grid.util";
import { filterPosthogDeadClick } from "@web/auth/posthog/posthog-dead-click-filter.util";
import { resolvePosthogEnvironment } from "@web/auth/posthog/posthog-environment.util";
import { filterPosthogBeforeSend } from "@web/auth/posthog/posthog-exception-filter.util";
import { filterPosthogCalendarGridGestures } from "@web/auth/posthog/posthog-grid-gesture-filter.util";
import { filterPosthogWebVitals } from "@web/auth/posthog/posthog-web-vitals-filter.util";
import { ENV_WEB } from "@web/common/constants/env.constants";
import { APP_VERSION } from "@web/common/constants/version.constants";
import { captureReferralFromUrl } from "@web/referral/referral-capture.util";

/** booking-web code-splitting can instantiate this module more than once. */
declare global {
  var __compassPosthogClient: PostHog | undefined;
}

let client: PostHog | undefined;

function storePosthogClient(posthog: PostHog): PostHog {
  client = posthog;
  globalThis.__compassPosthogClient = posthog;
  return posthog;
}

function readPosthogClient(): PostHog | undefined {
  if (client) return client;
  return globalThis.__compassPosthogClient;
}

/**
 * Initialize PostHog once, outside the React tree.
 *
 * `index.tsx` calls this before `root.render`, so PostHog's
 * `capture_unhandled_errors`/`capture_unhandled_rejections` handlers are
 * installed before IndexedDB and `sessionInit()` are awaited. A throw during
 * boot - the exact shape that left session 019fb57e blank with zero telemetry -
 * is then captured instead of vanishing. The React provider reads this client
 * after boot rather than owning a second initialization path.
 */
export function initPosthog(): PostHog | undefined {
  // Remember a friend's referral link even where analytics are off: the
  // account made later still has to be credited to them.
  const referral =
    typeof window === "undefined"
      ? null
      : captureReferralFromUrl(window.location.search);
  if (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("oppref")
  ) {
    // A direct unapproved ad URL cannot reuse an earlier click. The consent
    // landing script strips its URL before this function runs.
    withdrawChatgptMeasurement();
  }
  stripChatgptReferenceFromAddress();
  if (!posthogUtil.isPosthogEnabled()) return undefined;
  const existing = readPosthogClient();
  if (existing) {
    client = existing;
    return existing;
  }

  const search = typeof window === "undefined" ? "" : window.location.search;
  const adClick = captureAdClickProperties(search);
  const posthog = require("posthog-js").posthog as PostHog;
  posthog.init(ENV_WEB.POSTHOG_KEY as string, {
    api_host: ENV_WEB.POSTHOG_HOST!,
    // Assumes the US cloud; self-hosters on another instance would differ.
    ui_host: "https://us.posthog.com",
    // Captured errors land on the event as `$exception_list[]` (type, value,
    // stacktrace.frames) plus the flattened `$exception_types` /
    // `$exception_values` arrays. The legacy `$exception_type` /
    // `$exception_message` scalars are never sent by this SDK line, so a
    // query on them reads null for every event and looks like a broken
    // integration when nothing is wrong.
    capture_exceptions: {
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
      // Off on purpose: the app deliberately console.error's errors it
      // has already handled (a network blip during a session check, a
      // retryable 502 from a provider), so capturing console.error as an
      // exception turns every expected transient failure into a fresh
      // error-tracking issue. Genuinely uncaught errors/rejections are
      // still captured by the two handlers above.
      capture_console_errors: false,
    },
    // Drop known-unactionable exception signatures (SuperTokens/browser
    // network blips, CefSharp scanner noise, opaque "Script error.") before
    // they become issues, then the dead clicks posthog's own mutation clock
    // mis-scores on our static onboarding overlays, then the web vitals that
    // report a zero where a timing should be, then booking URL/token/PII
    // redaction (and dropping replay/autocapture/exceptions on /meet).
    capture_dead_clicks: {
      css_selector_ignorelist: [...CALENDAR_GRID_DEAD_CLICK_IGNORE_SELECTORS],
    },
    before_send: [
      filterPosthogAudience,
      filterPosthogBeforeSend,
      filterPosthogDeadClick,
      filterPosthogCalendarGridGestures,
      filterPosthogWebVitals,
      filterPosthogBookingTelemetry,
      filterAdClickTelemetry,
    ],
    // Inputs on public /meet pages include guest name, email, and notes.
    // Replay DOM/network metadata cannot be rewritten onto the booking
    // allowlist; before_send drops those captures on public booking routes.
    session_recording: {
      maskAllInputs: true,
    },
    // Web vitals were running entirely on PostHog's server-side default
    // (`$web_vitals_enabled_server_side` was true on every event, and
    // `$web_vitals_allowed_metrics` was null, so the project was not
    // restricting metrics). Stating it here instead means the setting is
    // reviewable in the diff and cannot be changed out from under a deploy by
    // a remote-config edit - client config wins over remote config in
    // posthog-js's `allowedMetrics` resolution.
    capture_performance: {
      web_vitals: true,
      web_vitals_allowed_metrics: ["LCP", "CLS", "FCP", "INP"],
      // posthog-js buffers metrics and flushes on exactly three triggers: a URL
      // change, the buffer reaching `web_vitals_allowed_metrics.length`, or
      // this timer. There is deliberately no pagehide flush, so anything still
      // buffered when the page unloads is simply lost. LCP and INP are only
      // reported by the web-vitals library on first interaction or page hide,
      // which is why they miss far more often than FCP.
      //
      // Shortening the window from posthog's 5000ms default does not rescue a
      // metric that arrives during unload - nothing can, short of a pagehide
      // flush upstream - but it does shrink the window in which an already
      // complete measurement sits unsent, which is where short visits lose
      // theirs. The cost is up to four `$web_vitals` events per pageview
      // instead of two, which is noise at this traffic volume.
      web_vitals_delayed_flush_ms: 1000,
    },
    // Product events are queued and sent in batches by the SDK. Keyboard
    // handlers only enqueue meaningful outcomes and never wait on transport.
    request_batching: true,
    opt_in_site_apps: true,
    person_profiles: "always",
  });
  // Staging and production share this PostHog project with the same key, so
  // without this, staging traffic is indistinguishable from production in
  // every insight (resolvePosthogEnvironment mirrors backend's `environment`
  // property for the same reason). The key is `version` to
  // match backend and sync events so a web regression can be attributed to
  // a release. `app_version` on the feedback event is a separate, existing
  // property and is left alone.
  registerPosthogSessionProperties(posthog);
  // Every later event, sign-ups and Meet pages turned on included, carries
  // the ad click that brought this browser here (see docs/internal/ad-conversions.md).
  // PostHog's persisted superproperties have their own lifetime; register
  // only the current click and unregister values left by an older one.
  for (const key of AD_CLICK_PROPERTY_KEYS) {
    if (!(key in adClick)) posthog.unregister(key);
  }
  if (Object.keys(adClick).length > 0) {
    posthog.register(adClick);
    // Backend conversions must also check ad_click_kind and ad_click_at, not
    // a historical ID by itself. Don't overwrite a person's acquisition on
    // a returning visit without a new click.
    if (hasAdClickParam(search)) {
      posthog.setPersonProperties(adClick);
    }
  }
  // Every later event, sign-up included, carries the friend's code, so
  // insights can split traffic and sign-ups by whether a referral brought it.
  if (referral) {
    posthog.register({ referral_code: referral.code });
    if (referral.fromLink) {
      posthog.capture("referral_link_visited", {
        referral_code: referral.code,
        path: window.location.pathname,
      });
    }
  }
  if (
    typeof navigator !== "undefined" &&
    isNonHumanUserAgent(navigator.userAgent)
  ) {
    posthog.opt_out_capturing();
  }

  return storePosthogClient(posthog);
}

/** Restore environment flags after a deliberate analytics identity reset. */
export function registerPosthogSessionProperties(posthog: PostHog): void {
  posthog.register({
    environment: resolvePosthogEnvironment(),
    version: APP_VERSION,
  });
  if (shouldRegisterInternalOrTestUserFromBrowser()) {
    posthog.register(posthogInternalOrTestUserRegistration());
  }
}

/**
 * The initialized PostHog instance, or undefined when PostHog is disabled or
 * has not been initialized yet. Non-React callers (e.g. the error boundary)
 * use this to report without a hook.
 */
export function getPosthogClient(): PostHog | undefined {
  return readPosthogClient();
}

/** Test-only: drop the singleton so initPosthog can run again. */
export function resetPosthogClientForTests(): void {
  client = undefined;
  delete globalThis.__compassPosthogClient;
}
