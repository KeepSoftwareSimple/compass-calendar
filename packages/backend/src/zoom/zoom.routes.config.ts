import express from "express";
import { verifySession } from "@backend/auth/session/session.middleware";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import zoomController from "@backend/zoom/zoom.controller";

/**
 * Zoom signs the exact request bytes, so the webhook is mounted before
 * SuperTokens and `express.json()` parse the body.
 */
export function mountZoomWebhook(app: express.Application): void {
  app.post(
    "/api/zoom/webhook",
    express.raw({ type: "*/*", limit: "64kb" }),
    zoomController.webhook,
  );
}

/** Zoom links for Compass Meet: connect, status, and disconnect. */
export class ZoomRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "ZoomRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route("/api/zoom/status")
      .all(verifySession())
      .get(zoomController.getStatus);

    this.app
      .route("/api/zoom/connect")
      .all(verifySession())
      .post(zoomController.connect);

    this.app
      .route("/api/zoom/disconnect")
      .all(verifySession())
      .post(zoomController.disconnect);

    // Zoom redirects the browser here; the signed state stands in for a session.
    this.app.route("/api/zoom/callback").get(zoomController.callback);

    return this.app;
  }
}
