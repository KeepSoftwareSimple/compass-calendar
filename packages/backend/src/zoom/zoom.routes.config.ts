import express from "express";
import rateLimit from "express-rate-limit";
import { verifySession } from "@backend/auth/session/session.middleware";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import zoomController from "@backend/zoom/zoom.controller";

const zoomLimiter = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
  });

const webhookLimiter = zoomLimiter(600);
const callbackLimiter = zoomLimiter(30);
const hostLimiter = zoomLimiter(60);

/**
 * Zoom signs the exact request bytes, so the webhook is mounted before
 * SuperTokens and `express.json()` parse the body.
 */
export function mountZoomWebhook(app: express.Application): void {
  app.post(
    "/api/zoom/webhook",
    webhookLimiter,
    express.raw({ type: "*/*", limit: "64kb" }),
    zoomController.webhook,
  );
}

/** Zoom links for Compass Meetings: connect, status, and disconnect. */
export class ZoomRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "ZoomRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route("/api/zoom/status")
      .all(verifySession())
      .get(hostLimiter, zoomController.getStatus);

    this.app
      .route("/api/zoom/connect")
      .all(verifySession())
      .post(hostLimiter, zoomController.connect);

    this.app
      .route("/api/zoom/disconnect")
      .all(verifySession())
      .post(hostLimiter, zoomController.disconnect);

    // Zoom redirects the browser here; the signed state stands in for a session.
    this.app
      .route("/api/zoom/callback")
      .get(callbackLimiter, zoomController.callback);

    return this.app;
  }
}
