# Ad conversions (Google Ads, Meta, ChatGPT Ads)

Compass sends no ad pixels. Conversions go to ad platforms server-side through
PostHog destinations, so switching them on is configuration, not code.

## What the app already records

- Landing with `gclid`, `gbraid`, `wbraid`, or `fbclid` stores the newest click
  for at most 90 days. ChatGPT references require the optional campaign-specific
  choice described below and expire at 30 days (see
  `apps/calendar-web/src/auth/posthog/ad-click.util.ts`).
- Browser events carry only the current click: `ad_gclid`, `ad_gbraid`,
  `ad_wbraid`, `ad_fbc` (Meta's `fb.1.<ms>.<fbclid>` format), or `ad_oppref`, with
  `ad_click_kind` (the source parameter) and `ad_click_at` (Unix milliseconds).
  Re-reading the same click during its lifetime does not refresh its original
  timestamp. Expired/replaced superproperties are not sent; deliberate logout,
  deleted accounts and a different identified account clear local attribution.
  The same-account refresh does not clear a valid click.
- The Google/Meta landing visit with a valid click also sets these on the PostHog person,
  allowing server events (payments and bookings received) to be attributed.
  The person's historical click IDs may remain for other previous networks;
  never use an ID in isolation.
- Conversion events to send:
  - `signup_completed`: an account was created (browser event, current ad click
    properties on the event).
  - `booking_page_enabled` with `first_time = true`: a host turned on a Meet page (browser event).
  - `booking_host_received_booking`: the acquired host received a confirmed
    guest booking (backend event, keyed by the Compass host's identity).
    `is_host_email_booking = true` means the guest address matches a known
    host login address after normalization; `false` means it does not.
    Missing means unknown. None of the addresses are exported.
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
   A host's first qualifying booking should also be counted once per acquired host.
   Do not connect the raw booking event to a primary conversion action: it
   includes repeat bookings and known same-email self-tests. Use the deduplicated
   offline selection below. Until that selection and provider matching are
   verified, use bounded Maximize Clicks for a pilot and judge it by activated
   hosts, not signup conversion or raw bookings.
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

## Prepare ChatGPT Ads conversion measurement

Compass keeps the same server-side approach; do not install another browser
pixel or share guest information. An OpenAI-provided `oppref` is an opaque
click identifier. Only a visitor to the tagged consultant landing with exactly
one nonblank reference and unambiguous campaign tags sees an optional,
unchecked advertising measurement choice. The reference is removed from the
address before analytics initializes and is never copied into CTA URLs.
Explicit opt-in stores the reference with its original visit time and consent
time in browser storage. The app transmits the reference only on a consented
`signup_completed` event, never as a person property. Declining or ignoring
the choice has no effect on the booking setup. Withdrawing from the same page
or Accounts settings removes the reference and prevents stale event properties
from being submitted. Logout and account-switch guards retain their prior
privacy boundary. Do not put a made-up or manually populated `oppref` in
an ad destination.

Owner setup: in Ads Manager's Conversions section, reuse the existing web
source, add the standard **Registration Completed** conversion, and provision
a dedicated Conversions API key for server-side export. Keep the key only in
secret storage. The live privacy policy is served by a separate marketing
site; its current language disclaims use of personal data for third-party
advertising. Review and update that policy before export, including the scope
of optional measurement, OpenAI as recipient, what is sent, the withdrawal
controls, and applicable consent requirements. The disabled validation function
must not record conversions. No policy publication or ad export is authorized
by this code change.

The initial conversion goal is a real completed account signup from the
Meetings setup campaign, not a page view or a click. For the server-side
mapping, use `signup_completed` once per acquired account, only production,
non-test/non-synthetic, with the eligible current `ad_click_kind = oppref`,
unchanged `ad_oppref`, original eligible click timestamp, and
`ad_click_campaign = consultants_meetings` (allowlisted on the tagged ad
landing). Require a numeric `ad_measurement_consent_at` at or after click time
and at or before conversion event time. Missing, future, withdrawn, and
otherwise invalid consent must fail closed. This separates clicks from the older Calendar campaign.
Verify the account context; do not map guest form submissions to host
registration. Use `registration_completed` with `data.type = customer_action`,
an opaque stable deduplication ID for that registration, the true event time
in milliseconds, `action_source = web`, a canonical non-sensitive source URL,
and `oppref`. Never send guest details, email, booking notes, or unrelated
account identifiers. Treat this as a planned mapping, not a live destination.
Use `validate_only: true` for payload validation before any actual event
submission. Reference: https://developers.openai.com/ads/conversions-api and
https://developers.openai.com/ads/conversion-tracking.

Track first published link and first genuine different-email guest booking
as separate first-party activation signals, and the first positive Compass
subscription as revenue, not the host's Stripe payment. No ad spend or
destination activation is part of this code change. Before adding or fixing
Ads Manager billing, confirm both the older Calendar campaign and the new
Meetings campaign are explicitly paused; a billing block is not a pause.

## Measure host activation before spending

Keep ad destinations off during validation. Page enablement is a setup milestone,
not proof a guest booked. In PostHog, use an ordered unique-person funnel:
campaign-tagged Meet landing, comparison, or switching guide → first page enabled → `booking_host_received_booking` with
`is_host_email_booking = false`.
Use the campaign on the entry event (`booking_landing_viewed`,
`compare_page_viewed`, or `guide_page_viewed` for the switching guide),
not the guest's session. Use a fixed 14-day conversion window and filter out
staging and synthetic/test users. Do not count events as
people: a host can receive several bookings or a confirmation may be retried.
The last step means at least one confirmed booking to a different known email
for the acquired host in the window, not necessarily their first lifetime booking.
An alternate-email self-test is indistinguishable from a different person; do
not claim every event is an external client. Exclude known internal/QA accounts
and do not count pre-classifier/missing values as qualified bookings.

The outcome event uses the existing Compass host identity after the durable
create operation confirms. It includes only a same-email boolean (or no boolean if unknown), no addresses,
reservation or click IDs.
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

For a 14-day campaign cohort, count unique acquired hosts who reach their first
observed qualifying confirmed booking after being enabled, not repeated bookings.
Use production only, exclude event/person test flags, and require the explicit
`is_host_email_booking = false` for qualification. The following HogQL first-event
selection reads all available history rather than accidentally counting renewals
or repeat bookings that happen to land inside the cohort window. Restrict the
campaign cohort *after* computing these firsts. This returns one row per observed
host/person; keep person IDs inside PostHog.

```sql
SELECT
    person_id,
    minIf(timestamp, event = 'booking_host_received_booking'
        AND properties.is_host_email_booking = false) AS first_booking_at,
    minIf(timestamp, event = 'payment_succeeded'
        AND toFloat(properties.value) > 0) AS first_paid_at
FROM events
WHERE timestamp >= toDateTime('2026-01-01 00:00:00')
    AND properties.environment = 'production'
    AND coalesce(properties.is_synthetic, false) = false
    AND coalesce(properties['$internal_or_test_user'], false) = false
    AND coalesce(person.properties.is_synthetic, false) = false
    AND coalesce(person.properties['$internal_or_test_user'], false) = false
    AND ((event = 'booking_host_received_booking'
        AND properties.is_host_email_booking = false)
        OR (event = 'payment_succeeded' AND toFloat(properties.value) > 0))
GROUP BY person_id
```

Set the history start to the earliest reliable measurement date, not the start
of the campaign window. This is first *observed*, and pre-instrumentation users
must not be reported as necessarily new. Join these firsts to the ordered campaign entrant → signup → first page publish
cohort using the same person, require the selected booking timestamp after publish
and within 14 days of entry, and exclude missing/zero timestamps. The subscription
metric selects the first positive invoice only and reports its own timestamp and
value, never a guest's payment. For an offline conversion export, retain the
immutable first qualifying event and click-at-conversion eligibility, one per
host/outcome, in a deduplicated export ledger; do not upload raw person IDs or
addresses to the ad network. Until verified, leave ad export disabled. For paid acquisition,
attribute each host's first observed positive Compass subscription invoice only,
using their first-paid timestamp and identity, not their guest's payment or a
renewal. Use enough historical invoice coverage to establish first payment; if the
history is incomplete, label the measure first *observed* positive invoice.
Keep all positive invoices (including renewals) in subscription revenue reporting,
deduplicated by `invoice_id` within each environment. A successful duplicate
Stripe event ID is ignored; a retry after another side effect fails can still
repeat analytics, so event counts are not invoices. Do not enable a Purchase
acquisition destination until first-payment-only selection/deduplication is verified.

## December 27 prelaunch reporting

The unpublished Google Ads consultants draft has the campaign URL suffix
`utm_source=google&utm_medium=cpc&utm_campaign=consultants_paid`.
The first-campaign setup view still inherits an account-level call asset and
does not expose account-level removal, device exclusions or conversion
actions. Keep the draft off until these controls can be verified. Do not
interpret a campaign-tagged pageview as a matched ad click.

Two separate production-only PostHog insights use the entry campaign and
explicit event/person synthetic-test exclusions:

- [First published booking link](https://us.posthog.com/project/165441/insights/vZ8kpSFD):
  ordered unique-person funnel (14-day window).
- [First positive Compass subscription invoice](https://us.posthog.com/project/165441/insights/cI99szXT):
  ordered unique-person funnel (60-day window to allow the card-free
  paid-booking trial), first observed positive invoice with an invoice ID.
  Renewals, guest payments and zero-dollar trials are not new acquisitions.

Both ran with only prelaunch tagged traffic and no signups, publishes or
subscription purchases. No Google Ads or Meta destination is connected.
A zero in this report before any confirmed positive billing capture is not
evidence that billing telemetry works.

The one-time hosted `staging-positive-subscription-proof.yml` uses a disposable
reserved-domain staging account and the normal app checkout route to establish
its Stripe customer mapping, then expires that unpaid test Checkout. It uses
Stripe's test PaymentMethod and the existing canonical staging monthly
price to create a positive test-only platform subscription invoice (not a
guest payment), waits for the signed webhook to reconcile that account, and
cleans up the exact Stripe customer and Compass account. It does not change
webhook configuration, catalog, tax settings, or production. The output
contains hashes of the exact synthetic user and sandbox invoice; confirm
a single matching `payment_succeeded` event independently in PostHog
with the staging environment, synthetic flags, $7.99 major-unit amount,
invoice ID, and USD currency. Do not export that event or treat this as a
matched campaign visitor or live payment. Keep ad destinations off until
attribution and real provider matching are established.
