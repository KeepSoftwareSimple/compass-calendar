import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { getLifetimeSignupCount } from "@backend/landing/signup-count.service";

export async function getPublicSignupCount(
  _req: Request,
  res: Response,
): Promise<void> {
  const count = await getLifetimeSignupCount();
  res.status(Status.OK).json({ count });
}
