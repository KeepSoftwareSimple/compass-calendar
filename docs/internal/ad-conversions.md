# Ad conversions (Google Ads, Meta)

Compass sends no ad pixels. Conversions go to ad platforms server-side through
PostHog destinations, so switching them on is configuration, not code.

## What the app already records

- Landing on any Compass page with `gclid`, `gbraid`, `wbraid` or `fbclid`
  stores the newest click for 90 days (`apps/calendar-web/src/auth/posthog/ad-click.util.ts`).
- From then on every PostHog event from that browser carries it as a property:
  `ad_gclid`, `ad_gbraid`, `ad_wbraid`, or `ad_fbc` (Meta's `fb.1.<ms>.<fbclid>` format).
- Conversion events to send:
  - `booking_page_enabled` with `first_time = true`: a host turned on a Meet page (the main conversion for Meet ads).
  - `signup_completed`: an account was created.
- Ad landing URLs should also carry `utm_source`, `utm_medium=cpc`, `utm_campaign`
  so PostHog web analytics and the funnel dashboard split paid traffic out.

## Switch on Google Ads

Needs: Google Ads account access, its 10-digit customer ID, one conversion action per event.

1. Google Ads > Goals > Settings: turn on enhanced conversions, method "Google Ads API".
2. Goals > Conversions > New conversion action > Conversions offline > "add data source later". Make "Meet page turned on" and "Sign up".
3. PostHog (project 165441) > Data pipeline > Destinations > Google Ads Conversions > Create. Connect the Google account, pick the customer ID and conversion action.
4. Filter: event `booking_page_enabled`, property `first_time` = true, property `ad_gclid` is set. Map the click id to `{event.properties.ad_gclid}`. Repeat for `signup_completed`.
5. Test, then enable.

## Switch on Meta

Needs: a Meta Pixel (Dataset) ID and a Conversions API access token from Events Manager.

1. Events Manager > Connect data > Web > set up manually > Conversions API. Copy the Dataset ID; Settings > Generate access token.
2. PostHog > Destinations > Meta Ads Conversions > Create. Paste Pixel ID and token.
3. Filter: same events as Google, property `ad_fbc` is set. User data: `fbc` = `{event.properties.ad_fbc}`, `em` = `{person.properties.email}`.
4. Use a Test Event Code first, then remove it.
