import type express from "express";
import rateLimit from "express-rate-limit";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import { requestDesktopReminder } from "@backend/landing/desktop-reminder.controller";

// Unauthenticated and it sends email, so keep it tight: a visitor needs one
// request, and nobody should be able to use it to flood an inbox.
// Bots fill this form a few times an hour with other people's addresses, so
// the window is a day, not minutes.
const desktopReminderLimiter = rateLimit({
  windowMs: 24 * 60 * 60_000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
});

export class LandingRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "LandingRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route("/api/landing/desktop-reminder")
      .post(desktopReminderLimiter, requestDesktopReminder);

    return this.app;
  }
}
