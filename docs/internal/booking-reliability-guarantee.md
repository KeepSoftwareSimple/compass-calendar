# Booking-link reliability guarantee: operator runbook

This is internal fulfillment guidance, not customer-facing terms. Use the current
published guarantee and terms; do not activate or advertise an offer from this
file. The reviewed scope is an active published link unusable for at least one
continuous minute attributable to Compass, free and paid hosts, one award per
account per rolling 12 months. Claims within 30 days. The published offer is
authoritative if approved wording changes.

## 1. Receive and investigate a claim

Support contact: `hello@compasscalendar.com` (the existing in-app support address).
Ask for the public booking link, approximate time and time zone, and what the
guest saw. Screenshots are optional; do not ask for guest information,
calendar contents, card details or private cancellation/management links.

Restore service first. Verify the actual host account through the existing
verified address/authenticated support process. Inspect the canonical public
link, monitoring, relevant incidents, deployment/recovery and service logs.
The external monitor runs at three-minute cadence. This cadence cannot measure
every one-minute failure. A failed sample alone does not establish duration,
and healthy samples outside a reported minute do not disprove it. Corroborate
UTC timestamps from guest attempts, service logs and incident/recovery intervals
where available, and accept credible customer evidence even when monitoring is
inconclusive. Never round a single sample to the monitor interval or require an
internal alert to honor a claim. Do not deny solely because logs are absent or
the guest cannot provide a screenshot.
Consider evidence of persistent unusability, distinguish deliberate
disablement, fully booked calendars, intentional availability settings,
declined cards and established independent external outages from Compass
faults, including integration errors. Acknowledge promptly; explain any
ineligible decision and offer human review.

Use the private support inbox and restricted case register, never a public
GitHub issue or analytics record. Each claim has one immutable case ID, host
account reference, incident/time window, decision/evidence pointer, prior
awards, intended grant dates, Stripe reference(s), verification status and
operator. Deduplicate the incident and check the rolling account cap before
creating anything. Reserve the approved case under one operator; repeated
reports of the same incident do not stack. No guest PII, tokens or customer
IDs belong in this repository or new analytics events.

## 2. Determine the billing path

Use the Compass **platform Billing** account, never a host's connected Stripe
merchant account. Read the host's current Compass account and corresponding
Stripe Customer and Subscription. Match the existing `billing.stripeCustomerId`,
`billing.stripeSubscriptionId` and/or authoritative `compassUserId` metadata.
Look for other live subscriptions, open/pending Checkout, invoices and
balances, existing schedules/discounts, payment status, cancellation and
current paid-through date. Never reuse a real customer from another account.

Confirm the precise start/end and next renewal (if any) with the host before
making the approved award. No cash alternative or surprise charge. Existing
cancellation rights remain; do not automatically reverse a cancellation or
enroll the user in auto-renewal as a condition of claiming.

### Unbilled/Free host: a one-year courtesy subscription

After authorization create/reuse the host's platform Customer and grant the
existing annual Compass Pro plan at 100% off its initial annual invoice, with
cancel-at-period-end set from creation. Use a dedicated operator-only
once-duration discount scoped to the Pro product and attach directly to the
subscription; do not issue shareable promotion codes or reuse a referral or
synthetic-journey coupon. No card collection. Preview and confirm zero invoice,
active status and a 12-month end date without renewal. Check for outstanding
balances or pre-existing subscriptions first. If Stripe requires a card or
would charge a nonzero amount, stop and resolve before committing.

### Monthly or annual subscriber: free year after paid-through date

Keep the same original subscription, product/price, quantity, cadence, billing
anchor and existing paid interval. Use a bounded schedule phase starting at
next ordinary renewal, lasting 12 calendar months with the Pro item 100%
discounted (12 monthly renewals or one annual renewal). Disable proration;
preview that the change does not immediately invoice or modify existing paid
time. The following phase restores the original pricing/terms only while
the user's existing renewal authorization remains. Communicate the next
nonzero renewal date and price, and give advance notice.

Never overwrite an existing discount/schedule, cancel request, overdue
invoice or complicated plan/balance. The test fixture does not cover these
cases. Inspect them individually and record the agreed outcome. Preserve
an existing cancellation; if a host wants the award after paid access ends,
arrange separate courtesy access for the relevant period with no overlap or
automatic charge. Do not silently shorten the award or re-enable billing.
If safe setup cannot be verified, pause and escalate rather than guessing.
Do not default to customer-credit balances, paused collection or forgiving
invoices; those do not inherently guarantee full access for the award term.

## 3. Execute the approved award and verify

- Before settlement, read the case and current Stripe state again. Use the
  stable private case ID in metadata and per-operation idempotency keys for
  API calls, e.g. `compass-guarantee:<case-id>:<operation>`. Stripe idempotency
  expires; the restricted case register remains the durable duplicate-grant
  guard. After any timeout, check actual Stripe objects/invoices first.
- Verify the actual subscription, discount, schedule phases, expiry, renewal
  and no new payment. Compare the invoice or upcoming preview to the approved
  dates. Confirm exactly one intended subscription and no cross-account or
  duplicate grant. For a future award, record scheduled state and follow up
  at the first renewal; do not claim a future invoice already paid.
- Verify the normal platform webhook applied to the **same** Compass account.
  Check stored billing identity, plan, period end, effective status and
  cancellation flag, and the authenticated billing UI. An active courtesy
  subscription should expose full Pro capabilities. Use safe reads and
  user-authorized UI checks for booking settings, existing links and Pro
  capabilities, such as paid booking configuration (without charging anyone)
  and branding. Connect setup still requires the host's own verified merchant
  account. Verify no link was disabled or existing booking altered.
- Check existing billing-notification behavior and any Stripe/Compass emails.
  A courtesy subscription can appear as an active subscription with auto-renewal
  off; do not misrepresent it as a real paid purchase or cancellation requested
  by the host. Send an explicit award confirmation with start/end dates, no
  charge, card/renewal behavior and next renewal amount if applicable. If
  notification or account state is misleading, stop and resolve before declaring
  success. Review at expiration/renewal, or earlier if the host cancels.
- Record sanitized result and dates in restricted case, confirm to host,
  schedule the necessary per-claim readback, and mark fulfilled only after
  verification. If pending/failing, keep the case open and name the blocker.

No permanent admin endpoint, production billing bypass, trial-date edits,
synthetic-account tag or Mongo status patch. The existing
`BILLING_BYPASS_EMAILS` is operator staging-only and does not grant an expiring
entitlement. Normal Billing status/webhooks are the access authority.

## 4. Verification evidence and limits

[Sandbox proof #5856, run 51856351183](https://github.com/KeepSoftwareSimple/compass-calendar/actions/runs/51856351183)
passed on 2026-12-25 22:21 UTC. This workflow is restricted to staging-cloud,
checks the configured platform key/price are test mode, uses disposable
Stripe test clocks and product/price/coupon/customer fixtures only, and
never advances into a nonzero invoice. The initial paid-through period is a
zero-dollar simulation, not a real purchase.

Observed results:
- Courtesy annual subscription: 12 months active, zero invoice, no card,
  canceled at period end.
- Monthly: 12 zero renewal invoices, unchanged paid-through boundary/cadence;
  original price restored in next-invoice preview only.
- Annual: one zero renewal invoice, unchanged paid-through boundary/cadence;
  original price restored in preview only.
- Two guard/duration tests passed; clocks and coupons deleted; disposable
  product/prices archived. No live resources, real Compass accounts or charge.

The sandbox proves Stripe mechanics, not hosted Compass account entitlement or
a complicated existing customer's discount/cancellation. Standard backend
[merge-group unit job 160317211906](https://github.com/KeepSoftwareSimple/compass-calendar/actions/runs/51854957382/job/160317211906)
passed 1,398 tests and a separate additional test (zero failures), including:
- `customer.subscription.created` without Checkout resolves user metadata
  and updates the stored subscription state in the database fixture (trialing).
- Active/past-due subscription allows writes when Stripe is configured.
- Positive invoice analytics and successful duplicate event handling.
- Subscribe/cancel billing confirmation transitions and outdated email skip.

The actual application resolves Meetings full/free access through
`booking-readiness.ts` / `assertBillingAllowsWrites`; billing state is updated
by `billing.webhook.service.ts` using the normal Stripe subscription mapping.
`billingConfirmationStillTrue` suppresses a stale subscribe notification when
cancel-at-period-end is true. A courtesy creation may emit raw
`checkout_completed`, while a zero-dollar invoice is not positive subscription
revenue; never treat raw checkout or courtesy activation as paid acquisition.
[Hosted staging acceptance #5886, run 51990411450](https://github.com/KeepSoftwareSimple/compass-calendar/actions/runs/51990411450/job/160747089394)
passed at 2026-12-26 18:33 UTC. It independently re-read the existing test
platform webhook's repaired event coverage through the read-only preflight.
Using the configured staging Pro $7.99/month test price, the one-time
guarded catalog correction verified zero active annual offers and created
exactly one licensed $79.99/year price on the same existing test product.
That canonical annual test price is retained for staging parity; no live
catalog, credentials, connected account or new product changed.

Observed hosted application results:
- A disposable staging Compass account was initially read-only, with no
  existing Stripe invoices or card.
- The normal signed Stripe webhook changed that same account to active,
  writable Pro. Authenticated billing status and subscription readback
  showed the exact one-year expiry, cancellation at period end, no card
  or renewal, and exactly one zero-dollar invoice.
- Advancing the test clock past expiry triggered the normal webhook and
  returned the same account to read-only, with no renewal invoice or
  positive payment.
- The exact disposable Compass account was deleted via its authenticated
  own-account endpoint; the sandbox clock and coupon were deleted.
  No real customer, payment, or recipient email was involved.

This verifies hosted free-host courtesy entitlement and expiry. The separate
monthly/annual existing-subscriber schedule proof establishes Stripe mechanics,
not a particular customer's complex discounts, cancellation or live renewal.
Neither proof establishes real inbox delivery of the award confirmation;
the per-claim validation and communication steps above remain required.

Stripe references:
[Coupons](https://docs.stripe.com/billing/subscriptions/coupons) and
[subscription schedule use cases](https://docs.stripe.com/billing/subscriptions/subscription-schedules/use-cases).
