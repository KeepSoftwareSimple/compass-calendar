import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { getPublicLandingStats } from "@backend/landing/public-stats.service";

export async function getPublicStats(
  _req: Request,
  res: Response,
): Promise<void> {
  const { signups, events } = await getPublicLandingStats();
  res.status(Status.OK).json({ signups, events });
}
