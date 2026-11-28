import type express from "express";
import authMiddleware from "@backend/auth/middleware/auth.middleware";
import { verifySession } from "@backend/auth/session/session.middleware";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import eventController from "./controllers/event.controller";

/**
 * Event Routes Configuration (B4). Strict-parsed at ingress with the core
 * event-command contracts; unknown/invalid input is rejected 400.
 */
export class EventRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "EventRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route(`/api/event`)
      .all(verifySession())
      .get(eventController.readAll)
      .post(eventController.create);

    this.app
      .route("/api/event/history/week")
      .all(verifySession())
      .post(eventController.readHistoryWeek);

    // Development only: bulk-delete a user's events.
    this.app
      .route(`/api/event/delete-all/:userId`)
      .all([verifySession(), authMiddleware.verifyIsDev])
      .delete(eventController.deleteAllByUser);

    this.app
      .route(`/api/event/:id`)
      .all(verifySession())
      .put(eventController.replace)
      .delete(eventController.delete);

    // RSVP to an invitation (WP-08). Same session gate as the other event
    // writes; billing/maintenance parity lives in the controller, and there
    // is deliberately no writable-calendar gate — answering an invitation is
    // allowed on viewer-access calendars.
    this.app
      .route(`/api/event/:id/rsvp`)
      .all(verifySession())
      .post(eventController.rsvp);

    return this.app;
  }
}
