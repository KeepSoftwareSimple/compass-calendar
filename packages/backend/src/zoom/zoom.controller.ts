import { type Request, type Response } from "express";
import { type SessionRequest } from "supertokens-node/framework/express";
import { Logger } from "@core/logger/winston.logger";
import { zObjectId } from "@core/types/object-id.schema";
import {
  ZOOM_RESULT_SEARCH_PARAM,
  type ZoomResult,
} from "@core/types/zoom.contracts";
import { CONFIG } from "@backend/common/constants/config.constants";
import { isZoomAvailable, zoomService } from "@backend/zoom/zoom.service";
import {
  verifyZoomWebhook,
  ZoomWebhookEventSchema,
  zoomUrlValidationResponse,
} from "@backend/zoom/zoom.webhook";

const logger = Logger("app:zoom.controller");

const sessionUserId = (req: SessionRequest) =>
  zObjectId.parse(req.session?.getUserId());

const meetingsUrl = (result: ZoomResult) =>
  `${CONFIG.FRONTEND_URL.replace(/\/+$/, "")}/meetings?${ZOOM_RESULT_SEARCH_PARAM}=${result}`;

const firstString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const headerString = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

class ZoomController {
  getStatus = async (req: SessionRequest, res: Response) => {
    res.json(await zoomService.getStatus(sessionUserId(req)));
  };

  connect = (req: SessionRequest, res: Response) => {
    if (!isZoomAvailable()) {
      res.status(404).json({ message: "Zoom is not available" });
      return;
    }
    res.json({ url: zoomService.connectUrl(sessionUserId(req)) });
  };

  callback = async (req: Request, res: Response) => {
    const code = firstString(req.query["code"]);
    const state = firstString(req.query["state"]);
    const connected =
      code && state ? await zoomService.completeConnect(code, state) : false;
    res.redirect(302, meetingsUrl(connected ? "connected" : "error"));
  };

  disconnect = async (req: SessionRequest, res: Response) => {
    await zoomService.disconnect(sessionUserId(req));
    res.status(204).end();
  };

  webhook = async (req: Request, res: Response) => {
    const secret = CONFIG.ZOOM_WEBHOOK_SECRET_TOKEN;
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (
      !secret ||
      !verifyZoomWebhook(
        secret,
        rawBody,
        headerString(req.headers["x-zm-signature"]),
        headerString(req.headers["x-zm-request-timestamp"]),
      )
    ) {
      res.status(401).end();
      return;
    }
    let json: unknown;
    try {
      json = JSON.parse(rawBody.toString("utf8"));
    } catch {
      res.status(400).end();
      return;
    }
    const parsed = ZoomWebhookEventSchema.safeParse(json);
    if (!parsed.success) {
      // Events we do not subscribe to: acknowledge so Zoom stops retrying.
      res.status(200).end();
      return;
    }
    if (parsed.data.event === "endpoint.url_validation") {
      res.json(
        zoomUrlValidationResponse(secret, parsed.data.payload.plainToken),
      );
      return;
    }
    await zoomService.handleDeauthorized(parsed.data.payload.user_id);
    logger.info("Zoom connection removed after deauthorization");
    res.status(200).end();
  };
}

export default new ZoomController();
