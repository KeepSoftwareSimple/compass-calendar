import type Stripe from "stripe";
import { Logger } from "@core/logger/winston.logger";
import { zObjectId } from "@core/types/object-id.schema";
import { type CreateBookingOperationRecord } from "@backend/booking/booking-operation.record";
import { bookingOperationRepository } from "@backend/booking/booking-operation.repository";
import {
  meetIsLiveMode,
  meetStripeGateway,
} from "@backend/booking/services/meet-payment.config";
import {
  decideMeetCheckout,
  readMeetCheckout,
} from "@backend/booking/services/meet-payment.stripe";

const logger = Logger("app:booking.payment");

async function reconcilePayment(
  op: CreateBookingOperationRecord,
  event?: Stripe.Event,
  cancelRequested = false,
): Promise<void> {
  const payment = op.payment;
  const stripe = meetStripeGateway();
  if (!stripe || !payment || payment.livemode !== meetIsLiveMode()) return;

  if (
    op.status === "compensated" &&
    payment.paymentIntentId &&
    !payment.refundStatus
  ) {
    // Compensation removes the reservation and provider event first. Only
    // then can we refund, and retries use the exact same Stripe key.
    const refund = payment.refundId
      ? await stripe.retrieveRefund(payment.stripeAccountId, payment.refundId)
      : await stripe.refundUnfulfilledBooking(
          payment.stripeAccountId,
          op._id.toHexString(),
          payment.paymentIntentId,
        );
    const status =
      refund.status === "succeeded"
        ? "succeeded"
        : refund.status === "failed" || refund.status === "canceled"
          ? "failed"
          : undefined;
    await bookingOperationRepository.recordPaymentRefund(
      op._id,
      refund.id,
      status,
    );
    if (status === "failed") {
      logger.error("Meet payment refund requires review", {
        operationId: op._id.toHexString(),
      });
    }
    return;
  }
  if (op.status !== "awaiting_payment") return;
  if (!payment.sessionId) {
    if (
      !event &&
      (cancelRequested || payment.expiresAt.getTime() < Date.now())
    ) {
      // No checkout URL was sent: it cannot be returned before the session
      // ID is saved. CAS ensures an attachment racing this update wins or
      // is rejected before any URL can be sent.
      await bookingOperationRepository.releaseUnpaidOperation(
        op._id,
        undefined,
      );
    }
    return;
  }

  const account = payment.stripeAccountId;
  const expected = {
    ...payment,
    sessionId: payment.sessionId,
    attemptId: op._id.toHexString(),
  };
  if (event && decideMeetCheckout(expected, event).kind === "ignore") return;
  let session = await stripe.retrieveCheckout(account, expected.sessionId);
  if (
    session.status === "open" &&
    (cancelRequested || payment.expiresAt.getTime() < Date.now())
  ) {
    // If creation and expiration race, Stripe may reject expiration because
    // the guest paid. The next recovery pass then observes paid.
    session = await stripe.expireCheckout(account, expected.sessionId);
  }
  const actual = readMeetCheckout(expected, account, session, event?.type);
  if (actual.kind === "paid") {
    await bookingOperationRepository.claimPaidOperation(
      op._id,
      expected.sessionId,
      actual.paymentIntentId,
    );
  } else if (actual.kind === "release") {
    await bookingOperationRepository.releaseUnpaidOperation(
      op._id,
      expected.sessionId,
    );
  }
}

export async function cancelUnpaidMeetCheckout(
  op: CreateBookingOperationRecord,
): Promise<void> {
  await reconcilePayment(op, undefined, true);
}

export async function applyMeetConnectEvent(
  event: Stripe.Event,
): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      break;
    default:
      return;
  }
  const id = zObjectId.safeParse(event.data.object.client_reference_id);
  if (!id.success) return;
  const op = await bookingOperationRepository.findById(id.data);
  if (op?.kind === "create") await reconcilePayment(op, event);
}

export async function reconcileMeetPayments(): Promise<void> {
  if (!meetStripeGateway()) return;
  for (const op of await bookingOperationRepository.listPaymentsToReconcile(
    8,
  )) {
    try {
      await reconcilePayment(op);
    } catch {
      // Do not send Stripe errors (which can contain guest or host details)
      // to logs. The next poll can safely retry the durable operation.
      logger.warn("Could not reconcile Meet payment", {
        operationId: op._id.toHexString(),
      });
    }
  }
}
