# Billing manual QA checklist

See [Billing And Trial](../features/billing.md).

On staging-cloud.

Do this after every prior embedded-billing package is deployed. Use a real
signed-in hosted account that is not on the bypass list.

1. **Signup trial step:** create a fresh account. Confirm **Start your 7-day
   free trial**, charge-date copy, and embedded Checkout in the auth modal.
   Pay with `4242 4242 4242 4242`. Celebration appears; status becomes
   `trialing`; anonymous events migrate.
2. **Abandoned trial step:** sign up again (or close the trial step with
   Escape). Confirm **Finish starting your trial**, **Add card**, and **Look
   around first**. Complete Checkout from the gate; celebration and
   `trialing` as in step 1.
3. **3DS:** from the gate or trial step, use `4000 0025 0000 3155`. Complete
   3DS inside the Stripe iframe (do not leave Compass). Celebration still
   fires through `onComplete`.
4. **Decline:** `4000 0000 0000 9995` is rejected inside the iframe. The ask
   stays up; no celebration; status stays `awaiting_checkout`.
5. **Update card:** Settings > Billing, Update card (`U`). Complete a
   setup-mode session. Toast "Card updated". The card row shows the new last4.
6. **Cancel then Resume:** Cancel (`C`) schedules end at period end. Resume
   (`R`) restores renewal. Toasts match the dates shown on the plan row.
7. **Receipt:** open a Receipt link. It loads a Stripe-hosted PDF in a new tab.
8. **Setup-mode webhook:** Stripe Dashboard (or Compass `app:billing.webhook`
   logs) shows a successful `checkout.session.completed` delivery for the
   setup-mode session (`mode: "setup"`), HTTP 200, and no
   `No Compass user for setup checkout session` / `No Stripe customer for
   setup checkout session` warning.
