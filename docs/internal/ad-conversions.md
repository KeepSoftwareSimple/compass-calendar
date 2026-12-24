# Ad conversions (Google Ads, Meta)

Compass sends no ad pixels. Conversions go to ad platforms server-side through
PostHog destinations, so switching them on is configuration, not code.

## What the app already records

- Landing on any Compass page with `gclid`, `gbraid`, `wbraid` or `fbclid`
  stores the newest click for 90 days (`apps/calendar-web/src/auth/posthog/ad-click.util.ts`).
- From then on every PostHog event from that browser carries it as a property:
  `ad_gclid`, `ad_gbraid`, `ad_wbraid`, or `ad_fbc` (Meta's `fb.1.<ms>.<fbclid>` format).
- The landing visit that carries the click also sets it on the PostHog person,
  so events the backend captures (payments, bookings received) can use
  `{person.properties.ad_gclid}` even though they never saw the browser.
- Conversion events to send:
  - `signup_completed`: an account was created (browser event, `ad_gclid` on the event).
  - `booking_page_enabled` with `first_time = true`: a host turned on a Meet page (browser event).
  - `payment_succeeded` with `value` > 0: a paid invoice, `value` in dollars and
    `currency` (backend event, use the person's `ad_gclid`). This is the
    revenue conversion to bid on once there are enough of them.
- Ad landing URLs should also carry `utm_source`, `utm_medium=cpc`, `utm_campaign`
  so PostHog web analytics and the funnel dashboard split paid traffic out.

## Switch on Google Ads

Needs: Google Ads account access, its 10-digit customer ID, one conversion action per event.

1. Google Ads > Goals > Settings: turn on enhanced conversions, method "Google Ads API".
2. Goals > Conversions > New conversion action > Conversions offline > "add data source later". Make "Meet page turned on" and "Sign up".
3. PostHog (project 165441) > Data pipeline > Destinations > Google Ads Conversions > Create. Connect the Google account, pick the customer ID and conversion action.
4. Filter: event `booking_page_enabled`, property `first_time` = true, property `ad_gclid` is set. Map the click id to `{event.properties.ad_gclid}`. Repeat for `signup_completed`.
   For "Purchase": event `payment_succeeded`, `value` > 0, person property `ad_gclid` is set. Map the click id to `{person.properties.ad_gclid}`, the value to `{event.properties.value}` and the currency to `{event.properties.currency}`.
5. Test, then enable.

## Switch on Meta

Needs: a Meta Pixel (Dataset) ID and a Conversions API access token from Events Manager.

1. Events Manager > Connect data > Web > set up manually > Conversions API. Copy the Dataset ID; Settings > Generate access token.
2. PostHog > Destinations > Meta Ads Conversions > Create. Paste Pixel ID and token.
3. Filter: same events as Google, property `ad_fbc` is set. User data: `fbc` = `{event.properties.ad_fbc}`, `em` = `{person.properties.email}`.
4. Use a Test Event Code first, then remove it.

## Measure host activation before spending

Keep ad destinations off during validation. Page enablement is a setup milestone,
not proof a guest booked. In PostHog, use an ordered unique-person funnel:
campaign-tagged Meet landing, comparison, or switching guide → first page enabled → `booking_host_received_booking`.
Use the campaign on the entry event (`booking_landing_viewed`,
`compare_page_viewed`, or `guide_page_viewed` for the switching guide),
not the guest's session. Use a fixed 14-day conversion window and filter out
staging and synthetic/test users. Do not count events as
people: a host can receive several bookings or a confirmation may be retried.
The last step means at least one confirmed booking for the acquired host in the
window, not necessarily the first booking in that host's lifetime.

The outcome event uses the existing Compass host identity after the durable
create operation confirms. It includes no guest data, reservation or click IDs.
Verify in staging that a tagged host reaches all three steps under the same
PostHog person after a signed-out guest books; an abandoned checkout must not
advance the funnel. Check that a test host is excluded from production reporting.
A browser with analytics disabled or with an unlinked anonymous identity cannot
be attributed; report that separately rather than guessing. This product event
does not turn on ad destinations or permit export of personal data.
