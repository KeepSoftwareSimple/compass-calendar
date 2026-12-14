import type express from "express";
import rateLimit from "express-rate-limit";
import { CommonRoutesConfig } from "@backend/common/common.routes.config";
import { getPublicSignupCount } from "@backend/landing/signup-count.controller";

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

export class PublicRoutes extends CommonRoutesConfig {
  constructor(app: express.Application) {
    super(app, "PublicRoutes");
  }

  configureRoutes(): express.Application {
    this.app
      .route("/api/public/signup-count")
      .get(publicReadLimiter, getPublicSignupCount);

    return this.app;
  }
}
