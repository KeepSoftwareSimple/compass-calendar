# Proposed booking-link guarantee (review only)

**Not binding; not approved for publication.** Do not merge into public copy or use in ads until measurement, reporting, eligibility, fulfillment, and owner approval are complete.

## Public preview

> **Your booking link goes down? Get a year of Compass Pro free.**
>
> If an active, published link is unusable for five continuous minutes because of Compass. [How it works]

The second line must appear immediately beside the headline and in the same view, with normal body contrast and size. If the proposed annual cap is adopted, include “One award per account per 12 months” beside the main qualification, not just deep in the terms. On narrow screens it wraps naturally. The link must point to accessible, final guarantee terms, not a modal requiring sign-in. Do not show an unqualified hero badge or claim uptime.

## Suggested placement

- `/`: a single compact trust block in the Meetings product overview below the actual benefits and just before its product detail CTA. Keep the main Compass hero about the two products.
- `/meet`: under the primary setup CTA and the no-card note, before the larger product comparison content. Repeat only via a short link near the final CTA if necessary.
- `/for/consultants`: beneath the free setup explanation, before the sample booking page. Keep the paid pricing/Stripe fee disclosure above it. Avoid adding more than one block per page.
- Ads: omit the guarantee initially. A finance-related promise in a responsive search ad could appear without its important limits; use only the approved outcome and product facts.

## Required terms and implementation questions

The terms page needs to define: who qualifies (active, published booking link; existing Free/Pro); what counts as unusable versus legitimately unavailable because of the host's calendar or configuration; what constitutes a Compass-caused failure, including provider failure when caused by Compass; the five continuous minutes measurement and accepted account-specific evidence; how the customer can report a failed booking and what happens when the system misses an outage; how the year of Pro is credited to existing Free/Pro subscribers, annual and monthly, without double billing or automatic surprise renewal; whether repeated incidents are eligible (working proposal, not approved: one award per account per rolling 12 months, both Free and paid hosts eligible; intentionally disabled or legitimately full links do not count, and provider outages are excluded only when independently established as not caused by Compass); concrete fulfillment timing and an appeal/contact path. No blanket exclusions and no requirement that the affected visitor authenticate. Final proposed terms and operational runbook must agree.

Current shared monitor polls every three minutes; these probes don't prove slot availability, and cannot establish a continuous five-minute user-specific failure without additional evidence. Never use a missing monitor alert as the sole basis for denying a report.

## Before enabling any public text

- Confirm product and booking-path evidence including account-specific failures; establish incident storage, owner-readable reporting, a transparent manual claim workflow and reliable entitlement credit.
- Verify free/pro entitlement and expiry behavior without charging or billing a real account; test repeat/idempotency, and no lost subscriptions.
- Obtain owner's approval for exact final terms, linked public page, disclosure, and support procedure. Then implement all three placements in a separate release with keyboard/mobile and crawlable HTML checks.
- Only after verified live availability and final copy should anyone consider guarantee-led ads. No automatic ad changes or spend.
