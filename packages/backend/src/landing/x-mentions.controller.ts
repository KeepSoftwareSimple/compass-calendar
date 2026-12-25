import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import {
  cachedXMentions,
  isXMentionsEnabled,
} from "@backend/landing/x-mentions.service";

/** The cached posts only: a visitor never causes a call to X. */
export function getXMentions(_req: Request, res: Response): void {
  res
    .status(Status.OK)
    .json({ enabled: isXMentionsEnabled(), posts: cachedXMentions() });
}
