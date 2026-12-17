import { type Request, type Response } from "express";
import { type ObjectId } from "mongodb";
import { type SessionRequest } from "supertokens-node/framework/express";
import { Status } from "@core/errors/status.codes";
import {
  EMAIL_CONFIRMATION_REQUIRED_CODE,
  EmailConfirmationResendResponseSchema,
} from "@core/types/email-lifecycle.contracts";
import { zObjectId } from "@core/types/object-id.schema";
import { resendEmailConfirmationForUser } from "@backend/email/email-confirmation";

const sessionUserId = (req: Request): ObjectId =>
  zObjectId.parse((req as SessionRequest).session?.getUserId());

export class EmailResendConfirmationController {
  resend = async (req: Request, res: Response): Promise<void> => {
    const result = await resendEmailConfirmationForUser(sessionUserId(req));
    if (result.status === "user_not_found") {
      res.status(Status.NOT_FOUND).json({ error: "User not found" });
      return;
    }
    if (result.status === "delivery_unavailable") {
      res.status(Status.FORBIDDEN).json({
        code: EMAIL_CONFIRMATION_REQUIRED_CODE,
        message:
          "This email address cannot receive confirmation mail. Use a different email or sign in with Google.",
      });
      return;
    }
    if (result.status === "send_failed") {
      res.status(Status.BAD_GATEWAY).json({
        code: "EMAIL_SEND_FAILED",
        message:
          "Could not send the confirmation email. Try again in a minute.",
      });
      return;
    }
    res
      .status(Status.OK)
      .json(
        EmailConfirmationResendResponseSchema.parse({ status: result.status }),
      );
  };
}

export default new EmailResendConfirmationController();
