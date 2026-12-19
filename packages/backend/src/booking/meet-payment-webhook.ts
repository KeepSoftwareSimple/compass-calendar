import express from "express";
import rateLimit from "express-rate-limit";
import { Logger } from "@core/logger/winston.logger";
import { meetStripeGateway } from "@backend/booking/services/meet-payment.config";
import { applyMeetConnectEvent } from "@backend/booking/services/meet-payment-settlement.service";
import { CONFIG } from "@backend/common/constants/config.constants";

const logger = Logger("app:booking.payment.webhook");

const meetStripeWebhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

export function mountMeetStripeWebhook(app: express.Application): void {
  app.post(
    "/api/booking/stripe-connect-webhook",
    meetStripeWebhookLimiter,
    express.raw({ type: "application/json", limit: "256kb" }),
    async (req, res) => {
      const stripe = meetStripeGateway();
      const secret = CONFIG.MEET_STRIPE_WEBHOOK_SECRET;
      if (!stripe || !secret) {
        res.sendStatus(503);
        return;
      }
      const signature = req.get("Stripe-Signature");
      if (!signature || !Buffer.isBuffer(req.body)) {
        res.sendStatus(400);
        return;
      }
      let event: Awaited<ReturnType<typeof stripe.verifyConnectEvent>>;
      try {
        event = await stripe.verifyConnectEvent(req.body, signature, secret);
      } catch {
        res.sendStatus(400);
        return;
      }
      try {
        await applyMeetConnectEvent(event);
        res.sendStatus(200);
      } catch {
        logger.warn("Could not settle Stripe Connect event", {
          eventId: event.id,
        });
        res.sendStatus(503);
      }
    },
  );
}
