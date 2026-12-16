import type express from "express";
import rateLimit, { type Options } from "express-rate-limit";
import { Logger } from "@core/logger/winston.logger";
import { shouldSkipEmailSignupRateLimitForSyntheticJourney } from "@backend/auth/email-signup-rate-limit-skip.util";
import { normalizeBookingClientIp } from "@backend/booking/booking-client-ip";
import { createBookingRateLimitStore } from "@backend/booking/booking-rate-limit.store";

const logger = Logger("app:auth.signup-abuse");

const HOUR_MS = 60 * 60 * 1000;

const rateLimitedBody = {
  code: "RATE_LIMITED",
  message: "Too many sign-up attempts. Try again later.",
};

const onSignupRateLimited: Options["handler"] = (
  _request,
  response,
  _next,
  options,
) => {
  logger.info("Email signup rate limit exceeded");
  response.setHeader("Retry-After", String(Math.ceil(options.windowMs / 1000)));
  response.status(options.statusCode).json(rateLimitedBody);
};

const skipSyntheticJourneySignup: Options["skip"] = () =>
  shouldSkipEmailSignupRateLimitForSyntheticJourney();

/** Per-IP budget for password sign-up (shared across app replicas). */
export const emailSignupPerIpLimiter = rateLimit({
  windowMs: HOUR_MS,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: false,
  store: createBookingRateLimitStore("signup:ip"),
  keyGenerator: (req) => normalizeBookingClientIp(req.ip),
  handler: onSignupRateLimited,
  skip: skipSyntheticJourneySignup,
});

/** Global budget so one botnet cannot exhaust mail by spreading IPs. */
export const emailSignupGlobalLimiter = rateLimit({
  windowMs: HOUR_MS,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: false,
  store: createBookingRateLimitStore("signup:global"),
  keyGenerator: () => "global",
  handler: onSignupRateLimited,
  skip: skipSyntheticJourneySignup,
});

/** Mounted on POST /api/signup before SuperTokens. */
export const emailSignupRateLimitMiddleware: express.RequestHandler[] = [
  emailSignupGlobalLimiter,
  emailSignupPerIpLimiter,
];
