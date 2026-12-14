import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import {
  getLifetimeSignupCount,
  getPublicLandingStats,
} from "@backend/landing/signup-count.service";

export async function getPublicStats(
  _req: Request,
  res: Response,
): Promise<void> {
  const { signups, events } = await getPublicLandingStats();
  res.status(Status.OK).json({ signups, events });
}

export async function getPublicSignupCount(
  _req: Request,
  res: Response,
): Promise<void> {
  const count = await getLifetimeSignupCount();
  res.status(Status.OK).json({ count });
}
