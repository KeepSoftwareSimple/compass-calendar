import { type Request, type Response } from "express";
import { type SessionRequest } from "supertokens-node/framework/express";
import { Status } from "@core/errors/status.codes";
import { type BookingLifecycleOperation } from "@core/types/booking-lifecycle.contracts";
import {
  CalendlyImportInputSchema,
  CalendlyLinkImportInputSchema,
} from "@core/types/calendly-import.contracts";
import { zObjectId } from "@core/types/object-id.schema";
import {
  bookingError,
  toBookingErrorResponse,
} from "@backend/booking/booking.error";
import { bookingLifecycleAnalytics } from "@backend/booking/booking-lifecycle.analytics";
import {
  importFromCalendly,
  importFromCalendlyLink,
} from "@backend/booking/calendly-import";
import { bookingBrandingService } from "@backend/booking/services/booking-branding.service";
import bookingPageService from "@backend/booking/services/booking-page.service";
import hostGuestRsvpNoticeService from "@backend/booking/services/host-guest-rsvp-notice.service";
import {
  beginMeetHostOnboarding,
  meetHostPaymentsStatus,
} from "@backend/booking/services/meet-payment-host.service";
import {
  getMeetPaymentTrialStatus,
  startMeetPaymentTrial,
} from "@backend/booking/services/meet-payment-trial.service";
import publicBookingService from "@backend/booking/services/public-booking.service";
import { routeParam } from "@backend/common/helpers/query-param";

const respondBookingError = (
  res: Response,
  error: unknown,
  operation?: BookingLifecycleOperation,
) => {
  const { status, body } = toBookingErrorResponse(error);
  if (operation) {
    bookingLifecycleAnalytics.emitRequestFailure({
      operation,
      code: body.code,
    });
  }
  res.status(status).json(body);
};

class BookingController {
  checkAddressAvailability = async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      res
        .status(Status.OK)
        .json(await bookingPageService.checkAddressAvailability(req.body));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getPage = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await bookingPageService.getAdminPage(userId);
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getPageStatus = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await publicBookingService.getHostPageStatus(userId);
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  putPage = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await bookingPageService.putAdminPage(userId, req.body);
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  claimNewMeetings = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await bookingPageService.claimNewMeetings(userId);
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  claimGuestRsvpReplies = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response =
        await hostGuestRsvpNoticeService.claimGuestRsvpReplies(userId);
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getHostUpcomingReservations = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await publicBookingService.listHostUpcomingReservations(
        userId,
        routeParam(req.params["slug"]) ?? "",
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  cancelHostReservation = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const reservationId = zObjectId.parse(req.params["id"]);
      await publicBookingService.cancelReservationForPageOwner(
        userId,
        routeParam(req.params["slug"]) ?? "",
        reservationId,
      );
      res.status(Status.OK).json({ ok: true });
    } catch (error) {
      respondBookingError(res, error, "cancel");
    }
  };

  getBranding = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      res
        .status(Status.OK)
        .json(await bookingBrandingService.getBranding(userId));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  putBranding = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      res
        .status(Status.OK)
        .json(await bookingBrandingService.putBranding(userId, req.body));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  createOneTimeLink = async (req: SessionRequest, res: Response) => {
    try {
      const userId = zObjectId.parse(req.session?.getUserId());
      const response = await bookingPageService.createOneTimeLink(
        userId,
        req.body,
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  importCalendly = async (req: SessionRequest, res: Response) => {
    try {
      const { token } = CalendlyImportInputSchema.parse(req.body);
      res.status(Status.OK).json(await importFromCalendly(token));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  /** Public: a guest setting up Meet before sign-up can import too. */
  importCalendlyLink = async (req: Request, res: Response) => {
    try {
      const { link } = CalendlyLinkImportInputSchema.parse(req.body);
      res.status(Status.OK).json(await importFromCalendlyLink(link));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getHostPaymentsStatus = async (req: SessionRequest, res: Response) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(
        await meetHostPaymentsStatus(zObjectId.parse(req.session?.getUserId())),
      );
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getPaymentTrial = async (req: SessionRequest, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      res.json(
        await getMeetPaymentTrialStatus(
          zObjectId.parse(req.session?.getUserId()),
        ),
      );
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  startPaymentTrial = async (req: SessionRequest, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      res.json(
        await startMeetPaymentTrial(zObjectId.parse(req.session?.getUserId())),
      );
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  onboardHostPayments = async (req: SessionRequest, res: Response) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(
        await beginMeetHostOnboarding(
          zObjectId.parse(req.session?.getUserId()),
        ),
      );
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  beginPaidCheckout = async (req: Request, res: Response) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(
        await publicBookingService.beginPaidCheckout(
          routeParam(req.params["slug"]) ?? "",
          req.body,
        ),
      );
    } catch (error) {
      respondBookingError(res, error, "create");
    }
  };

  getCheckoutStatus = async (req: Request, res: Response) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(await publicBookingService.getCheckoutStatus(req.body?.token));
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  cancelUnpaidCheckout = async (req: Request, res: Response) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(
        await publicBookingService.cancelUnpaidCheckout(req.body?.token),
      );
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getPublicPage = async (req: Request, res: Response) => {
    try {
      const response = await publicBookingService.getPublicPage(
        routeParam(req.params["slug"]) ?? "",
        req.query["oneTimeToken"],
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  getPublicSlots = async (req: Request, res: Response) => {
    try {
      const response = await publicBookingService.getSlots(
        routeParam(req.params["slug"]) ?? "",
        {
          start: req.query["start"],
          end: req.query["end"],
          timeZone: req.query["timeZone"],
          meetingTypeId: req.query["meetingTypeId"],
          oneTimeToken: req.query["oneTimeToken"],
        },
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  createReservation = async (req: Request, res: Response) => {
    try {
      const response = await publicBookingService.createReservation(
        routeParam(req.params["slug"]) ?? "",
        req.body,
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error, "create");
    }
  };

  getPublicReservation = async (req: Request, res: Response) => {
    try {
      const parsedId = zObjectId.safeParse(req.params["id"]);
      const token =
        typeof req.query["token"] === "string" ? req.query["token"].trim() : "";
      if (!parsedId.success || !token) {
        respondBookingError(
          res,
          bookingError("RESERVATION_NOT_FOUND", "Reservation not found"),
        );
        return;
      }
      const response = await publicBookingService.getPublicReservation(
        parsedId.data,
        token,
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  patchPublicReservation = async (req: Request, res: Response) => {
    try {
      const parsedId = zObjectId.safeParse(req.params["id"]);
      if (!parsedId.success) {
        respondBookingError(
          res,
          bookingError("RESERVATION_NOT_FOUND", "Reservation not found"),
        );
        return;
      }
      const response = await publicBookingService.patchPublicReservation(
        parsedId.data,
        req.body,
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error, "edit");
    }
  };

  cancelReservation = async (req: Request, res: Response) => {
    try {
      const reservationId = zObjectId.parse(req.params["id"]);
      await publicBookingService.cancelReservation(reservationId, req.body);
      res.status(Status.OK).json({ ok: true });
    } catch (error) {
      respondBookingError(res, error, "cancel");
    }
  };

  getReservationSlots = async (req: Request, res: Response) => {
    try {
      const parsedId = zObjectId.safeParse(req.params["id"]);
      if (!parsedId.success) {
        respondBookingError(
          res,
          bookingError("RESERVATION_NOT_FOUND", "Reservation not found"),
        );
        return;
      }
      const response = await publicBookingService.getReservationSlots(
        parsedId.data,
        {
          token: req.query["token"],
          start: req.query["start"],
          end: req.query["end"],
          timeZone: req.query["timeZone"],
        },
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error);
    }
  };

  rescheduleReservation = async (req: Request, res: Response) => {
    try {
      const parsedId = zObjectId.safeParse(req.params["id"]);
      if (!parsedId.success) {
        respondBookingError(
          res,
          bookingError("RESERVATION_NOT_FOUND", "Reservation not found"),
        );
        return;
      }
      const response = await publicBookingService.rescheduleReservation(
        parsedId.data,
        req.body,
      );
      res.status(Status.OK).json(response);
    } catch (error) {
      respondBookingError(res, error, "reschedule");
    }
  };
}

export default new BookingController();
