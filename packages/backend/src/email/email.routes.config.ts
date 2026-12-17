import express from "express";
import rateLimit from "express-rate-limit";
import { type SessionRequest } from "supertokens-node/framework/express";
import { verifySession } from "@backend/auth/session/session.middleware";
import { createBookingRateLimitStore } from "@backend/booking/booking-rate-limit.store";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import emailConfirmController from "@backend/email/controllers/email.confirm.controller";
import emailReflectionController from "@backend/email/controllers/email.reflection.controller";
import emailResendConfirmationController from "@backend/email/controllers/email.resend-confirmation.controller";
import emailUnsubscribeController from "@backend/email/controllers/email.unsubscribe.controller";
import emailWebhookController from "@backend/email/controllers/email.webhook.controller";

export const RESEND_WEBHOOK_PATH = "/api/email/webhooks/resend";

const unsubscribeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const resendWebhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

const confirmationResendUserKey = (req: express.Request): string =>
  `email-confirm-resend:${(req as SessionRequest).session?.getUserId?.() ?? "unknown"}`;

const confirmationResendPerMinuteBody = {
  code: "RATE_LIMITED",
  message: "Wait a minute before requesting another confirmation email.",
};

const confirmationResendDailyBody = {
  code: "RATE_LIMITED",
  message: "Too many confirmation emails today. Try again tomorrow.",
};

const confirmationResendPerMinuteLimiter = rateLimit({
  windowMs: 60_000,
  limit: 1,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: false,
  store: createBookingRateLimitStore("email-confirm-resend:minute"),
  keyGenerator: confirmationResendUserKey,
  handler: (_request, response, _next, options) => {
    response.setHeader(
      "Retry-After",
      String(Math.ceil(options.windowMs / 1000)),
    );
    response.status(options.statusCode).json(confirmationResendPerMinuteBody);
  },
});

const confirmationResendDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: false,
  store: createBookingRateLimitStore("email-confirm-resend:day"),
  keyGenerator: confirmationResendUserKey,
  handler: (_request, response, _next, options) => {
    response.setHeader(
      "Retry-After",
      String(Math.ceil(options.windowMs / 1000)),
    );
    response.status(options.statusCode).json(confirmationResendDailyBody);
  },
});

/**
 * Resend HMAC is over the exact request bytes. SuperTokens and
 * `express.json()` both parse JSON and would destroy the signature, so this
 * route must be mounted before those middlewares.
 */
export function mountResendEmailWebhook(app: express.Application): void {
  app.post(
    RESEND_WEBHOOK_PATH,
    resendWebhookLimiter,
    express.raw({ type: "*/*" }),
    emailWebhookController.handleResend,
  );
}

export class EmailRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "EmailRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route("/api/email/unsubscribe")
      .get(unsubscribeLimiter, emailUnsubscribeController.showConfirmation)
      .post(
        unsubscribeLimiter,
        express.urlencoded({ extended: false }),
        emailUnsubscribeController.confirmUnsubscribe,
      );

    this.app
      .route("/api/email/confirm")
      .get(unsubscribeLimiter, emailConfirmController.showConfirmation)
      .post(
        unsubscribeLimiter,
        express.urlencoded({ extended: false }),
        emailConfirmController.confirm,
      );

    this.app
      .route("/api/email/reflection")
      .get(unsubscribeLimiter, emailReflectionController.showConfirmation)
      .post(
        unsubscribeLimiter,
        express.urlencoded({ extended: false }),
        emailReflectionController.confirmEnable,
      );

    this.app.route("/api/email/confirmation/resend").all(verifySession()).post(
      // Per-minute first, so a double click rejected by the minute limit
      // does not also use up one of the 5 daily sends.
      confirmationResendPerMinuteLimiter,
      confirmationResendDailyLimiter,
      emailResendConfirmationController.resend,
    );

    return this.app;
  }
}
