import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { Logger } from "@core/logger/winston.logger";
import { zObjectId } from "@core/types/object-id.schema";
import {
  ReferralClaimRequestSchema,
  type ReferralClaimResponse,
  type ReferralSummaryResponse,
  ReferralSummaryResponseSchema,
} from "@core/types/referral.types";
import {
  BillingHttpError,
  logBillingHttpError,
} from "@backend/billing/billing.errors";
import referralService from "@backend/billing/referral/referral.service";

const logger = Logger("app:referral.controller");

const sessionUserId = (req: Request): string =>
  zObjectId.parse(req.session?.getUserId()).toString();

const sendError = (res: Response, e: unknown) => {
  if (e instanceof BillingHttpError) {
    logBillingHttpError(logger, e);
    res.status(e.status).json({ error: e.clientMessage });
    return;
  }
  logger.error("Referral request failed", e);
  res.status(Status.INTERNAL_SERVER).json({ error: "Internal server error" });
};

class ReferralController {
  getSummary = async (
    req: Request<never, ReferralSummaryResponse, never, never>,
    res: Response<ReferralSummaryResponse | { error: string }>,
  ) => {
    try {
      const summary = await referralService.getSummary(sessionUserId(req));
      res.status(Status.OK).json(ReferralSummaryResponseSchema.parse(summary));
    } catch (e) {
      sendError(res, e);
    }
  };

  /**
   * Always 200 for a well-formed code: the browser forgets the code either
   * way, and a rejection reason would only help someone probe codes.
   */
  claim = async (
    req: Request<never, ReferralClaimResponse, unknown, never>,
    res: Response<ReferralClaimResponse | { error: string }>,
  ) => {
    try {
      const body = ReferralClaimRequestSchema.safeParse(req.body ?? {});
      if (!body.success) {
        res
          .status(Status.BAD_REQUEST)
          .json({ error: "Invalid referral code." });
        return;
      }
      const result = await referralService.claim(
        sessionUserId(req),
        body.data.code,
      );
      if (!result.claimed) {
        logger.info(`Referral claim skipped: ${result.reason}`);
      }
      res.status(Status.OK).json({ claimed: result.claimed });
    } catch (e) {
      sendError(res, e);
    }
  };
}

export default new ReferralController();
