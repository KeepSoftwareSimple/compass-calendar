import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { CONFIG } from "@backend/common/constants/config.constants";
import { confirmEmail } from "@backend/email/email-confirmation";
import { pageShell } from "@backend/email/email-page";
import { parseUnsubscribeUserId } from "@backend/email/email-unsubscribe";
import { resolveUserIdFromUnsubscribeToken } from "@backend/email/services/email-suppression.service";

const heading = (text: string) =>
  `<h1 style="margin:0 0 12px;font-size:22px;line-height:30px;color:#111827;">${text}</h1>`;
const paragraph = (text: string) =>
  `<p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#4b5563;">${text}</p>`;

const TITLE = "Confirm your email";

const invalidPage = () =>
  pageShell(
    TITLE,
    `${heading("This link is no longer valid")}${paragraph("Sign in to Compass to keep using your calendar.")}`,
  );

const confirmPage = (token: string) =>
  pageShell(
    TITLE,
    `${heading(TITLE)}
     ${paragraph("Confirm this is your email to get a few short tips for using Compass.")}
     <form method="post" action="/api/email/confirm">
       <input type="hidden" name="token" value="${token.replace(/"/g, "&quot;")}" />
       <button type="submit" style="background:#2563eb;color:#ffffff;border:none;border-radius:6px;padding:12px 20px;font-size:16px;cursor:pointer;">Confirm</button>
     </form>`,
  );

const confirmedPage = () =>
  pageShell(
    TITLE,
    `${heading("Your email is confirmed")}
     ${paragraph(`Your first tip is on its way. <a href="${CONFIG.FRONTEND_URL.replace(/\/+$/, "")}/week" style="color:#2563eb;">Open Compass</a>`)}`,
  );

/**
 * Token-authenticated, like the unsubscribe page. GET only shows a button so
 * a mail scanner that opens links can't confirm an address for its owner.
 */
export class EmailConfirmController {
  showConfirmation = async (req: Request, res: Response): Promise<void> => {
    const token =
      typeof req.query["token"] === "string" ? req.query["token"] : "";
    const page =
      token && parseUnsubscribeUserId(token)
        ? confirmPage(token)
        : invalidPage();
    res.status(Status.OK).type("html").send(page);
  };

  confirm = async (req: Request, res: Response): Promise<void> => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    const userId = await resolveUserIdFromUnsubscribeToken(token);
    const result = userId ? await confirmEmail(userId) : "not_found";
    res
      .status(Status.OK)
      .type("html")
      .send(result === "not_found" ? invalidPage() : confirmedPage());
  };
}

export default new EmailConfirmController();
