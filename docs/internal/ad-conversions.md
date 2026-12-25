# Ad conversions (Google Ads, Meta)

Compass sends no ad pixels. Conversions go to ad platforms server-side through
PostHog destinations, so switching them on is configuration, not code.

## What the app already records

- Landing on any Compass page with `gclid`, `gbraid`, `wbraid` or `fbclid`
  stores the newest click for at most 90 days (`apps/calendar-web/src/auth/posthog/ad-click.util.ts`).
- Browser events carry only the current click: `ad_gclid`, `ad_gbraid`,
  `ad_wbraid`, or `ad_fbc` (Meta's `fb.1.<ms>.<fbclid>` format), with
  `ad_click_kind` (the source parameter) and `ad_click_at` (Unix milliseconds).
  Re-reading the same click during its lifetime does not refresh its original
  timestamp. Expired/replaced superproperties are not sent; deliberate logout,
  deleted accounts and a different identified account clear local attribution.
  The same-account refresh does not clear a valid click.
- The landing visit with a valid click also sets these on the PostHog person,
  allowing server events (payments and bookings received) to be attributed.
  The person's historical click IDs may remain for other previous networks;
  never use an ID in isolation.
- Conversion events to send:
  - `signup_completed`: an account was created (browser event, `ad_gclid` on the event).
  - `booking_page_enabled` with `first_time = true`: a host turned on a Meet page (browser event).
  - `booking_host_received_booking`: the acquired host received a confirmed
    guest booking (backend event, keyed by the Compass host's identity).
  - `payment_succeeded` with `value` > 0: a Compass subscription's paid invoice,
    `invoice_id`, `value` in dollars and `currency` (backend event, keyed by the
    Compass customer identity). This is subscription revenue, not money that a
    guest paid to a host through Stripe Connect. It also includes renewals.
- Ad landing URLs should also carry `utm_source`, `utm_medium=cpc`, `utm_campaign`
  so PostHog web analytics and the funnel dashboard split paid traffic out.

### Required click eligibility before any conversion export

Check `ad_click_kind` matches the destination's supported click-ID field
(`gclid` → `ad_gclid`, `fbclid` → `ad_fbc`; other Google identifiers only if
the destination supports them). Require a nonempty current ID and numeric
`ad_click_at` no later than the conversion timestamp, within the destination's
configured attribution window and never beyond the 90-day storage maximum.
Browser conversions use the event properties; server conversions use the
corresponding identified person's properties. Exclude older records missing
kind/timestamp and mismatched historical IDs. Verify that the click belongs
to the acquired host, not the signed-out guest, and exclude staging/tests.
Do not enable any destination until these filters are verified.

## Switch on Google Ads

Needs: Google Ads account access, its 10-digit customer ID, one conversion action per event.

1. Google Ads > Goals > Settings: turn on enhanced conversions, method "Google Ads API".
2. Goals > Conversions > New conversion action > Conversions offline > "add data source later". Make "Meet page turned on" and "Sign up".
3. PostHog (project 165441) > Data pipeline > Destinations > Google Ads Conversions > Create. Connect the Google account, pick the customer ID and conversion action.
4. Filter: event `booking_page_enabled`, property `first_time` = true,
   and the required click eligibility above for `gclid`. Map the click id to
   `{event.properties.ad_gclid}`. Repeat for `signup_completed`.
   Keep these secondary setup signals, not proof of a booking or a purchase.
   Do not enable a raw `payment_succeeded` destination as an acquisition goal:
   it includes renewals and may include retries. A verified first-paid-only
   signal must use the attributed person's click, initial positive invoice
   value and currency, and a stable deduplication key. Keep acquisition counted
   once per acquired host, separate from invoice revenue. Use Google Ads
   Count = One for acquisition (one conversion per ad interaction); still
   deduplicate by acquired host in Compass reporting.
   A host's first confirmed booking should also be counted once per acquired host.
5. Test in staging, validate matching real click IDs, and only then enable
   approved conversion actions. Ad destinations and campaigns stay off during QA.

## Switch on Meta

Needs: a Meta Pixel (Dataset) ID and a Conversions API access token from Events Manager.

1. Events Manager > Connect data > Web > set up manually > Conversions API. Copy the Dataset ID; Settings > Generate access token.
2. PostHog > Destinations > Meta Ads Conversions > Create. Paste Pixel ID and token.
3. Apply the same acquisition vs revenue distinction and test-account exclusions
   as Google, with the required click eligibility above for `fbclid`.
   For browser events, the click lookup is `{event.properties.ad_fbc}`;
   for backend events, validate the corresponding person property. Do not export
   guest email, booking metadata, or other personal data.
4. Use a Test Event Code first, then remove it; do not activate before review.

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

## Evidence and pre-ad validation

As checked on 2026-12-25, project 165441 has a staging trace from the
2026-12-22 tagged test journey. The first page publish at 17:09:25 UTC
and confirmed host booking at 17:10:25 UTC belong to the same identified host;
the publish kept the campaign tag. The earlier landing and CTA at 13:15 UTC
belong to a different anonymous PostHog person. The earlier OAuth failed, and
that same anonymous tagged person emitted `logout_completed` at 17:06:05 UTC.
The logout hook intentionally resets the PostHog identity before the next
successful login. This interrupted run does not prove a continuous
visitor-to-host identity chain; respect that privacy boundary. Never force an
alias or join two people solely because they carry the same
campaign tag. Until a fresh uninterrupted journey is verified, report the
campaign-tagged first publish → confirmed booking on the same host as a
conditional activation funnel, not as visitor-to-booking conversion. Production
landing events have captured `ad_gclid`, but that alone proves neither an ad
conversion nor a real ad click. No subscription `payment_succeeded` event was
listed in this project's taxonomy at the time of the check. The live platform
billing webhook is enabled and already listens for `invoice.payment_succeeded`;
this verifies configuration only, not delivery or ingestion, and does not imply
that the separate sandbox is configured identically. Live `invoice.payment_failed`
is not subscribed, which affects failure observability rather than success
attribution. Review any event-list changes separately; do not change live billing
for an ad QA test.

Before enabling destinations:

1. In a fresh non-production browser context, open the staging Meetings landing
   with a unique QA `utm_campaign`, `utm_source`, `utm_medium=cpc` and a
   clearly synthetic `gclid`. Keep all destinations disabled; do not send
   synthetic click IDs to ad networks. Use a designated staging test host and
   normal OAuth/signup. Check that the click survives CTA, redirect and signup,
   and that the identified host has it as a person property. Repeat for the
   other landing/guide surfaces used by actual ads.
2. Publish the first free link and book it as a signed-out staging guest in a
   separate browser. Verify one calendar event and one confirmed reservation;
   the entry, first publish and host outcome must share a PostHog person, and the
   guest must not be identified as the host. Confirm the exact QA campaign on
   the entry and publish. Cancel the test booking; a failed/abandoned payment
   must not yield a host-confirmed outcome. Exclude staging and synthetic/test
   traffic from production reports.
3. Separately verify a Compass subscription (not a guest's paid meeting) using
   the staging platform billing Stripe sandbox, not the live Connect account.
   Ensure the test host is the same acquired person. Use a positive test-mode
   invoice, not a zero-dollar trial checkout; verify `payment_succeeded` arrives
   with matching host identity, invoice ID, positive major-unit value and
   currency. Re-deliver the exact sandbox webhook and verify no extra capture on
   success; clean up the sandbox subscription. This real sandbox subscription
   route remains pending unless the existing staging host and billing sandbox
   can complete it unattended. Never charge or replay in production as QA.
4. Before spending, verify that the ad platform can match an actual click to
   its conversion when explicitly enabled for a controlled pilot. PostHog-only
   capture checks do not establish matching or delivery to an ad network.

## Acquisition and revenue definitions

For a 14-day campaign cohort, count unique acquired hosts who reach at least one
confirmed booking after being enabled, not repeated bookings. For paid acquisition,
attribute each host's first observed positive Compass subscription invoice only,
using their first-paid timestamp and identity, not their guest's payment or a
renewal. Use enough historical invoice coverage to establish first payment; if the
history is incomplete, label the measure first *observed* positive invoice.
Keep all positive invoices (including renewals) in subscription revenue reporting,
deduplicated by `invoice_id` within each environment. A successful duplicate
Stripe event ID is ignored; a retry after another side effect fails can still
repeat analytics, so event counts are not invoices. Do not enable a Purchase
acquisition destination until first-payment-only selection/deduplication is verified.
