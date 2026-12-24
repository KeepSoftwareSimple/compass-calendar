# Meet paid booking rollout

The first rollout is US-dollar prices on ordinary one-on-one meeting types.
Host Stripe accounts receive direct charges in their own dashboard, with no
Compass transaction fee. Compass subscription billing is separate. A guest
sees the price before leaving for Stripe. Canceling a confirmed meeting does
not automatically refund it; the host can refund from Stripe. Hosts can add
a short cancellation policy to each paid type, shown before the guest pays.
Charging for a session is a Compass Pro feature: hosts on the free plan keep
unlimited free meetings, but cannot set a price, and their paid types offer no
times. Checkouts already in flight still settle. A paid checkout
that Compass cannot fulfill is refunded only after compensation has removed
any reservation and provider event.

## Stage before enabling

1. In a Stripe Connect sandbox, create an active dedicated platform payment
   method configuration. Block every method except cards (and supported
   immediate card-backed wallets if explicitly tested). Do not use a default
   configuration that lets hosts enable delayed payment methods.
2. Register `POST /api/booking/stripe-connect-webhook` for connected-account
   events: Checkout Session completed, expired, async payment succeeded,
   and async payment failed. Do not point the platform billing webhook here.
3. In GitHub's staging-cloud Environment, set the dedicated Connect restricted
   secret key and webhook signing secret as `MEET_STRIPE_SECRET_KEY` and
   `MEET_STRIPE_WEBHOOK_SECRET`. Set the payment configuration ID in
   `MEET_STRIPE_PAYMENT_CONFIGURATION` and enable the staging switch
   `MEET_STRIPE_NEW_CHECKOUTS`. Do not print secrets or copy staging values
   into production. Use the normal release workflow.
4. With an authorized staging host, connect a sandbox merchant in Meeting
   Settings and save one $1.00 paid type and one free type. Guest first-entry
   and return should work on both desktop and mobile. Verify payment is
   attributed to the merchant account and no subscription changes.
5. Verify decline, abandoning and releasing a checkout, overlap with a
   different-duration free type, duplicate/delayed webhooks, the missing webhook
   recovery poll, provider conflict after payment, and a successful automatic
   refund of the unfulfilled payment. Verify one event, one booking and the
   expected confirmation/reminder flow; no record should appear before payment.
   Check that disabling the switch halts new charges without halting settlement.
6. Only after those checks, repeat configuration with independent live
   credentials and equivalent card-only settings. Use only no-charge production
   smoke tests unless a live transaction is separately agreed.

## Pause or recover

Set `MEET_STRIPE_NEW_CHECKOUTS=false` to pause new paid checkouts. Do not remove
the Connect keys or webhook while there are unsettled checkouts or refunds.
The worker reconciles Checkout and refunds independently of the entry switch.
Investigate `app:booking.payment` warnings with the recorded operation ID. Never
delete an unpaid hold blindly or manually refund before locating any provider
event and the canonical payment. Do not roll back to a version that cannot
read paid operation records while a payment is in flight.
