import { Logger } from "@core/logger/winston.logger";
import { emailListIncludes } from "@core/util/email.util";
import { logMongoNetworkError } from "@core/util/mongo-network-error.util";
import { verifyCancelToken } from "@backend/booking/booking-cancel-token";
import { bookingOperationRepository } from "@backend/booking/booking-operation.repository";
import {
  buildBookAgainUrl,
  guestActionUrls,
} from "@backend/booking/booking-page.mapper";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { bookingReservationRepository } from "@backend/booking/booking-reservation.repository";
import {
  MEET_PAYMENT_TRIAL_ENDING_STEP,
  meetPaymentTrialStatusFor,
} from "@backend/booking/services/meet-payment-trial.service";
import { resolveMeetLinksByEventId } from "@backend/booking/services/owner-upcoming-meet-links";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import {
  billingConfirmationContent,
  billingConfirmationStillTrue,
  isBillingConfirmationKind,
  meetPaymentTrialEndingContent,
} from "@backend/email/billing-confirmation";
import {
  bookingGuestEmailLedgerId,
  bookingGuestEmailSendAt,
  isBookingGuestEmailKind,
  loadBookingReminderHost,
  renderBookingGuestEmail,
} from "@backend/email/booking-guest-email";
import { renderBookingHostEmail } from "@backend/email/booking-host-email.content";
import { loadBookingHostEmailDispatchContext } from "@backend/email/booking-host-email.context";
import { type BookingHostEmailKind } from "@backend/email/booking-host-email.id";
import {
  bookingReconnectStillRequired,
  enqueueBookingReconnectAlerts,
  loadReconnectAlertHost,
  reconnectEmailContent,
} from "@backend/email/booking-reconnect-email";
import { emailAnalytics } from "@backend/email/email.analytics";
import {
  EMAIL_SEND_BATCH_SIZE,
  EMAIL_SEND_CLAIM_LEASE_MS,
  EMAIL_SEND_POLL_INTERVAL_MS,
  EMAIL_SEND_PROVIDER_SPACING_MS,
  emailSendBackoffMs,
} from "@backend/email/email.constants";
import {
  startEmailSendHeartbeat,
  stopEmailSendHeartbeat,
} from "@backend/email/email.heartbeat";
import {
  appendWelcomeEmailUtm,
  renderPlainEmail,
  renderWelcomeEmail,
} from "@backend/email/email-layout";
import { type EmailSendRecord } from "@backend/email/email-send.record";
import { emailSendRepository } from "@backend/email/email-send.repository";
import {
  buildReflectionEnableUrl,
  buildUnsubscribeTokenForUser,
  buildUnsubscribeUrls,
  type EmailUnsubscribeScope,
  isBookingHostEmailStopped,
  isEmailSequenceStopped,
} from "@backend/email/email-unsubscribe";
import { buildEmailProvider } from "@backend/email/providers/email.client";
import {
  type EmailProvider,
  type EmailSendInput,
} from "@backend/email/providers/email.port";
import { ReservedRecipientError } from "@backend/email/providers/reserved-recipient";
import {
  REFLECTION_CONFIRMATION_STEP,
  reflectionConfirmationContent,
} from "@backend/email/reflection-confirmation";
import { dispatchReflectionBatch } from "@backend/email/reflection-dispatch";
import {
  enqueueDueReflections,
  reflectionEligible,
} from "@backend/email/reflection-enrollment";
import { findWelcomeStep } from "@backend/email/welcome-sequence";
import {
  getWelcomeEmailContent,
  referralSettingsHref,
} from "@backend/email/welcome-sequence.content";
import { loadWelcomeSequenceUser } from "@backend/email/welcome-sequence.context";
import { isWelcomeEmailEnabled } from "@backend/email/welcome-sequence.enrollment";
import {
  deferPreviewLoopDailyCap,
  ensurePreviewLoopEnrollments,
  handlePreviewLoopAfterSend,
  isPreviewLoopOverDailyCap,
  isPreviewLoopRow,
  welcomeUserForSkipIf,
} from "@backend/email/welcome-sequence.preview-loop";
import {
  buildWelcomeResendTemplateVariables,
  getWelcomeStepCtaBaseHref,
  getWelcomeStepTemplateAlias,
  hasReferralPostscript,
} from "@backend/email/welcome-sequence.templates";
import { isSyntheticAccount } from "@backend/user/synthetic-account.service";

const logger = Logger("app:email.dispatch");

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const isAllowlistedRecipient = (email: string): boolean => {
  const allowlist = CONFIG.EMAIL_ALLOWLIST;
  return allowlist.length === 0 || emailListIncludes(allowlist, email);
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * The unsubscribe links for a recipient and the headers that carry them.
 * Both are absent when the signing secret is unset: a send without a token
 * goes out with no unsubscribe affordance rather than a broken one.
 */
const resolveUnsubscribe = (
  userIdHex: string,
  scope?: EmailUnsubscribeScope,
): {
  readonly unsubscribe: ReturnType<typeof buildUnsubscribeUrls> | undefined;
  readonly headers: Record<string, string>;
} => {
  const token = buildUnsubscribeTokenForUser(userIdHex);
  if (token === null) {
    return { unsubscribe: undefined, headers: {} };
  }
  const unsubscribe = buildUnsubscribeUrls(token, scope);
  return {
    unsubscribe,
    headers: {
      "List-Unsubscribe": unsubscribe.listUnsubscribeHeader,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
};

const isInvalidRecipientError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  // Refused before it reached the provider: a test or reserved address.
  if (error instanceof ReservedRecipientError) {
    return true;
  }
  // Only request-validation statuses mean the address itself is bad. A 401 or
  // 403 ("API key is invalid") is our misconfiguration and must retry toward
  // `failed`, or a revoked key silently skips every email.
  const message = error.message;
  return (
    /\(\s*(400|422)\s*\)/.test(message) &&
    /invalid|recipient|bounce|undeliverable/i.test(message)
  );
};

/** The per-row facts every dispatch path reports on: ids, log prefix, analytics. */
type DispatchRowContext = {
  readonly row: EmailSendRecord;
  readonly userIdHex: string;
  readonly label: string;
  readonly analyticsBase?: Record<string, boolean | number | string>;
};

export class EmailDispatchService {
  #pollTimer: ReturnType<typeof setInterval> | undefined;
  #pendingCycle: Promise<void> | undefined;
  #provider: EmailProvider | undefined;

  private getProvider(): EmailProvider {
    if (!this.#provider) {
      this.#provider = buildEmailProvider(CONFIG);
    }
    return this.#provider;
  }

  startPolling = (): void => {
    if (!isWelcomeEmailEnabled() || this.#pollTimer) {
      return;
    }
    startEmailSendHeartbeat();
    this.#runCycle();
    this.#pollTimer = setInterval(() => {
      this.#runCycle();
    }, EMAIL_SEND_POLL_INTERVAL_MS);
  };

  stopPolling = async (): Promise<void> => {
    stopEmailSendHeartbeat();
    if (this.#pollTimer) {
      clearInterval(this.#pollTimer);
      this.#pollTimer = undefined;
    }
    await this.#pendingCycle;
  };

  dispatchDue = async (): Promise<void> => {
    if (!isWelcomeEmailEnabled()) {
      return;
    }

    const now = new Date();
    try {
      await enqueueDueReflections(now);
    } catch {
      logger.error("Reflection enrollment cycle failed");
    }
    try {
      await enqueueBookingReconnectAlerts(now);
    } catch {
      logger.warn("Booking reconnect enrollment cycle failed");
    }
    const claimed = await emailSendRepository.claimDue(
      now,
      EMAIL_SEND_BATCH_SIZE,
      EMAIL_SEND_CLAIM_LEASE_MS,
    );

    const reflections: EmailSendRecord[] = [];
    for (const row of claimed) {
      switch (row.sequence) {
        case "booking-host":
          await this.#dispatchBookingHostRow(row);
          break;
        case "booking-reconnect":
          await this.#dispatchBookingReconnect(row);
          break;
        case "booking-guest":
          await this.#dispatchBookingGuestRow(row);
          break;
        case "reflection":
          if (row.stepKey === REFLECTION_CONFIRMATION_STEP)
            await this.#dispatchReflectionConfirmation(row);
          else {
            reflections.push(row);
            continue;
          }
          break;
        case "welcome":
          await this.#dispatchWelcomeRow(row);
          break;
        case "billing":
          await this.#dispatchBillingConfirmation(row);
          break;
        default: {
          const sequence: never = row.sequence;
          throw new Error(`Unknown email sequence: ${sequence}`);
        }
      }
      await sleep(EMAIL_SEND_PROVIDER_SPACING_MS);
    }

    if (reflections.length)
      await dispatchReflectionBatch(reflections, this.getProvider());
    await ensurePreviewLoopEnrollments(now);
  };

  #runCycle = (): void => {
    if (this.#pendingCycle) {
      return;
    }
    const cycle = this.dispatchDue().catch((error: unknown) => {
      logMongoNetworkError(
        logger,
        "Welcome email dispatch cycle failed",
        error,
        error instanceof Error
          ? { message: error.message }
          : { error: String(error) },
      );
    });
    this.#pendingCycle = cycle;
    void cycle.finally(() => {
      if (this.#pendingCycle === cycle) {
        this.#pendingCycle = undefined;
      }
    });
  };

  async #skipRow(context: DispatchRowContext, reason: string): Promise<void> {
    const { row, userIdHex, label, analyticsBase } = context;
    await emailSendRepository.markSkipped(row._id, reason);
    void emailAnalytics.capture({
      event: "email_skipped",
      userId: userIdHex,
      step: row.stepKey,
      properties: analyticsBase,
    });
    logger.info(`${label} skipped`, {
      rowId: row._id,
      stepKey: row.stepKey,
      reason,
    });
  }

  // The tail every sequence shares: re-check the stop signal and the row's
  // claim inside the try so an unsubscribe or a competing worker that lands
  // mid-dispatch cancels the row instead of double-sending, then send and
  // either record the send or back off toward `failed`.
  async #deliverRow(
    context: DispatchRowContext,
    delivery: {
      readonly stillSendable: () => Promise<boolean>;
      readonly send: EmailSendInput;
      readonly afterSent?: () => Promise<void>;
    },
  ): Promise<void> {
    const { row, userIdHex, label, analyticsBase } = context;

    try {
      if (!(await delivery.stillSendable())) {
        await emailSendRepository.markCanceled(row._id);
        return;
      }
      if (!(await emailSendRepository.isQueued(row._id))) {
        return;
      }

      const result = await this.getProvider().send(delivery.send);
      const marked = await emailSendRepository.markSent(
        row._id,
        result.messageId,
      );
      if (!marked) {
        return;
      }
      void emailAnalytics.capture({
        event: "email_sent",
        userId: userIdHex,
        step: row.stepKey,
        properties: analyticsBase,
      });
      logger.info(`${label} sent`, {
        rowId: row._id,
        stepKey: row.stepKey,
      });
      await delivery.afterSent?.();
    } catch (error) {
      const message = errorMessage(error);
      if (isInvalidRecipientError(error)) {
        await this.#skipRow(context, message);
        return;
      }

      const nextAttemptAt = new Date(
        Date.now() + emailSendBackoffMs(row.attemptCount + 1),
      );
      const updated = await emailSendRepository.recordFailure(
        row._id,
        message,
        nextAttemptAt,
      );
      if (updated?.status === "failed") {
        void emailAnalytics.capture({
          event: "email_failed",
          userId: userIdHex,
          step: row.stepKey,
          properties: analyticsBase,
        });
      }
      logger.warn(`${label} send failed`, {
        rowId: row._id,
        stepKey: row.stepKey,
        message,
      });
    }
  }

  async #dispatchBookingHostRow(row: EmailSendRecord): Promise<void> {
    const userIdHex = row.userId.toHexString();
    const kind = row.stepKey as BookingHostEmailKind;
    const context: DispatchRowContext = {
      row,
      userIdHex,
      label: "Booking host email",
      analyticsBase: {
        sequence: "booking-host",
        kind,
        reservation_id: row.reservationId?.toHexString() ?? "",
      },
    };
    const skip = (reason: string) => this.#skipRow(context, reason);

    const reservationId = row.reservationId;
    if (!reservationId) {
      await skip("Missing reservation");
      return;
    }

    const booking = await loadBookingHostEmailDispatchContext({
      userId: row.userId,
      reservationId,
    });
    if (!booking) {
      await skip("Missing booking context");
      return;
    }

    if (isSyntheticAccount(booking.user.email, booking.user.isSynthetic)) {
      await skip("Synthetic account");
      return;
    }

    if (isBookingHostEmailStopped(booking.user.emailPreferences)) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }

    if (!isAllowlistedRecipient(booking.user.email)) {
      await skip("Recipient not allowlisted");
      return;
    }

    const reservation = booking.reservation;

    const { unsubscribe, headers } = resolveUnsubscribe(
      userIdHex,
      "booking-host",
    );

    const rendered = renderBookingHostEmail({
      kind,
      guestName: reservation.guestName,
      guestEmail: reservation.guestEmail,
      notes: reservation.notes,
      answers: reservation.answers,
      cancelReason: reservation.cancelReason,
      rescheduleReason: reservation.rescheduleReason,
      durationMinutes: booking.durationMinutes,
      pageTimeZone: booking.page.timeZone,
      guestTimeZone: reservation.guestTimeZone,
      slotStart: reservation.slotStart,
      slotEnd: reservation.slotEnd,
      previousSlotStart: reservation.previousSlotStart,
      conference: booking.conference,
      openInCompassUrl: booking.openInCompassUrl,
      unsubscribe,
      hostFirstName: booking.user.firstName,
    });

    await this.#deliverRow(context, {
      stillSendable: async () => {
        const fresh = await loadBookingHostEmailDispatchContext({
          userId: row.userId,
          reservationId,
        });
        return (
          !!fresh && !isBookingHostEmailStopped(fresh.user.emailPreferences)
        );
      },
      send: {
        idempotencyKey: row._id,
        to: booking.user.email,
        // Hitting Reply answers the guest, not Compass.
        replyTo: reservation.guestEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        headers,
      },
    });
  }

  async #dispatchBookingGuestRow(row: EmailSendRecord): Promise<void> {
    const userIdHex = row.userId.toHexString();
    const context: DispatchRowContext = {
      row,
      userIdHex,
      label: "Booking guest email",
      analyticsBase: { sequence: "booking-guest", kind: row.stepKey },
    };
    const skip = (reason: string) => this.#skipRow(context, reason);

    const kind = row.stepKey;
    const reservationId = row.reservationId;
    if (!isBookingGuestEmailKind(kind) || !reservationId) {
      await skip("Unknown booking guest email");
      return;
    }

    // Cancelled, moved, or turned off since this row was queued: the row no
    // longer describes a meeting the guest should hear about.
    const isCurrent = async () => {
      const reservation =
        await bookingReservationRepository.findById(reservationId);
      const page =
        reservation &&
        (await bookingPageRepository.findById(reservation.pageId));
      if (!reservation || !page || reservation.status !== "confirmed") {
        return null;
      }
      // Legacy guest reminder rows have no revision suffix. Let those already
      // queued deliver once with their existing schedule/setting.
      const legacyReminder =
        kind === "reminder" &&
        row._id ===
          `booking-guest:${reservationId.toHexString()}:${reservation.slotStart.getTime()}:reminder`;
      const matches =
        row._id === bookingGuestEmailLedgerId(kind, reservation) &&
        row.sendAt.getTime() ===
          bookingGuestEmailSendAt(kind, reservation).getTime();
      if (
        (!legacyReminder && !matches) ||
        ((legacyReminder || kind === "follow-up") && !page.guestEmails) ||
        (kind !== "follow-up" && reservation.slotStart.getTime() <= Date.now())
      ) {
        return null;
      }
      return { reservation, page };
    };

    const current = await isCurrent();
    if (!current) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }
    const { reservation, page } = current;

    const host = await loadBookingReminderHost(page.userId);
    if (!host) {
      await skip("Missing host");
      return;
    }
    if (isSyntheticAccount(host.email, host.isSynthetic)) {
      await skip("Synthetic account");
      return;
    }
    const isHostReminder = kind === "host-reminder";
    const recipient = isHostReminder ? host.email : reservation.guestEmail;
    if (
      !recipient ||
      (isHostReminder && isBookingHostEmailStopped(host.emailPreferences))
    ) {
      await skip("Recipient unavailable");
      return;
    }
    // If someone books themselves, send one reminder instead of two.
    if (
      isHostReminder &&
      emailListIncludes([reservation.guestEmail], recipient)
    ) {
      await skip("Host and guest have the same address");
      return;
    }
    if (!isAllowlistedRecipient(recipient)) {
      await skip("Recipient not allowlisted");
      return;
    }

    const bookingUrl =
      page.enabled && page.bookingSlug
        ? buildBookAgainUrl(page.bookingSlug, page, reservation)
        : null;
    if (kind === "follow-up" && !bookingUrl) {
      await skip("Booking page is off");
      return;
    }

    let meetLink: string | null = null;
    if (kind !== "follow-up" && reservation.calendarEventId) {
      try {
        const links = await resolveMeetLinksByEventId(
          page.userId,
          page.destinationCalendarId,
          [reservation],
        );
        meetLink = links.get(reservation.calendarEventId) ?? null;
      } catch {
        // The calendar invite still has the link.
      }
    }

    // The booking operation already holds the token used in the provider invite.
    // Do not copy it to the email ledger, analytics, or a new token store.
    const operation =
      kind !== "follow-up" &&
      (await bookingOperationRepository.findCreateByReservationId(
        reservationId,
      ));
    const actionUrls =
      operation &&
      verifyCancelToken(reservation.cancelTokenHash, operation.cancelToken)
        ? guestActionUrls(reservationId.toHexString(), operation.cancelToken)
        : undefined;
    const hostDisplayName = host.name?.trim() || host.firstName?.trim() || "";
    const rendered = renderBookingGuestEmail({
      kind,
      hostName: hostDisplayName || "your host",
      hostFirstName: host.firstName,
      pageTimeZone: page.timeZone,
      actionUrls,
      guestName: reservation.guestName,
      guestTimeZone: reservation.guestTimeZone,
      slotStart: reservation.slotStart,
      slotEnd: reservation.slotEnd,
      meetLink,
      location: page.meetingLocation ?? null,
      bookingUrl,
    });

    await this.#deliverRow(context, {
      stillSendable: async () => (await isCurrent()) !== null,
      send: {
        idempotencyKey: row._id,
        to: recipient,
        // A reply reaches the other person in the meeting, never Compass.
        replyTo: isHostReminder ? reservation.guestEmail : host.email,
        ...(!isHostReminder && hostDisplayName
          ? { fromName: `${hostDisplayName} via Compass` }
          : {}),
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        headers: {},
      },
    });
  }

  async #dispatchReflectionConfirmation(row: EmailSendRecord): Promise<void> {
    const userIdHex = row.userId.toHexString();
    const context: DispatchRowContext = {
      row,
      userIdHex,
      label: "Reflection confirmation email",
    };
    const user = await mongoService.user.findOne({ _id: row.userId });
    if (!user || !reflectionEligible(user)) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }
    if (!isAllowlistedRecipient(user.email)) {
      await this.#skipRow(context, "Recipient not allowlisted");
      return;
    }
    const { unsubscribe, headers } = resolveUnsubscribe(
      userIdHex,
      "reflection",
    );
    const rendered = renderWelcomeEmail(
      row.stepKey,
      reflectionConfirmationContent(user.reflectionPreferences!.timeZone),
      unsubscribe,
      user.firstName,
    );
    await this.#deliverRow(context, {
      stillSendable: async () => {
        const fresh = await mongoService.user.findOne({ _id: row.userId });
        return !!fresh && reflectionEligible(fresh);
      },
      send: { idempotencyKey: row._id, to: user.email, ...rendered, headers },
    });
  }

  async #dispatchBookingReconnect(row: EmailSendRecord): Promise<void> {
    const context: DispatchRowContext = {
      row,
      userIdHex: row.userId.toHexString(),
      label: "Booking reconnect alert",
      analyticsBase: { sequence: "booking-reconnect" },
    };
    const key = row.reconnectEpisode;
    if (!key || key.principalId !== context.userIdHex) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }
    const user = await loadReconnectAlertHost(row.userId);
    if (!user || user.emailPreferences?.suppressedAt) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }
    if (
      isSyntheticAccount(user.email, user.isSynthetic) ||
      !isAllowlistedRecipient(user.email)
    ) {
      await this.#skipRow(context, "Recipient excluded from reconnect alerts");
      return;
    }
    const rendered = renderPlainEmail({
      ...reconnectEmailContent(),
      firstName: user.firstName,
      signOff: "Compass",
    });
    await this.#deliverRow(context, {
      stillSendable: async () => {
        const fresh = await loadReconnectAlertHost(row.userId);
        return (
          !!fresh &&
          fresh.email === user.email &&
          !fresh.emailPreferences?.suppressedAt &&
          !isSyntheticAccount(fresh.email, fresh.isSynthetic) &&
          isAllowlistedRecipient(fresh.email) &&
          (await bookingReconnectStillRequired(key))
        );
      },
      send: {
        idempotencyKey: row._id,
        to: user.email,
        ...rendered,
        headers: {},
      },
    });
  }

  async #dispatchBillingConfirmation(row: EmailSendRecord): Promise<void> {
    const userIdHex = row.userId.toHexString();
    const kind = row.stepKey;
    const context: DispatchRowContext = {
      row,
      userIdHex,
      label: "Billing confirmation email",
      analyticsBase: { sequence: "billing" },
    };
    if (kind === MEET_PAYMENT_TRIAL_ENDING_STEP) {
      const user = await mongoService.user.findOne({ _id: row.userId });
      const trial = meetPaymentTrialStatusFor(user);
      if (
        !user ||
        trial.state !== "active" ||
        user.emailPreferences?.suppressedAt
      ) {
        await emailSendRepository.markCanceled(row._id);
        return;
      }
      if (
        isSyntheticAccount(user.email, user.isSynthetic) ||
        !isAllowlistedRecipient(user.email)
      ) {
        await this.#skipRow(context, "Recipient excluded from trial reminders");
        return;
      }
      const rendered = renderWelcomeEmail(
        kind,
        meetPaymentTrialEndingContent(new Date(trial.endsAt)),
        undefined,
        user.firstName,
      );
      await this.#deliverRow(context, {
        stillSendable: async () => {
          const fresh = await mongoService.user.findOne({ _id: row.userId });
          return (
            meetPaymentTrialStatusFor(fresh).state === "active" &&
            !fresh?.emailPreferences?.suppressedAt
          );
        },
        send: {
          idempotencyKey: row._id,
          to: user.email,
          ...rendered,
          headers: {},
        },
      });
      return;
    }
    if (!isBillingConfirmationKind(kind)) {
      await this.#skipRow(context, "Unknown billing confirmation");
      return;
    }
    const user = await mongoService.user.findOne({ _id: row.userId });
    if (!user || !billingConfirmationStillTrue(user, kind)) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }
    if (isSyntheticAccount(user.email, user.isSynthetic)) {
      await this.#skipRow(context, "Synthetic account");
      return;
    }
    if (!isAllowlistedRecipient(user.email)) {
      await this.#skipRow(context, "Recipient not allowlisted");
      return;
    }
    // Transactional: confirms an action the user took, so no unsubscribe link.
    const rendered = renderWelcomeEmail(
      kind,
      billingConfirmationContent(kind, user.billing),
      undefined,
      user.firstName,
    );
    await this.#deliverRow(context, {
      stillSendable: async () => {
        const fresh = await mongoService.user.findOne({ _id: row.userId });
        return !!fresh && billingConfirmationStillTrue(fresh, kind);
      },
      send: {
        idempotencyKey: row._id,
        to: user.email,
        ...rendered,
        headers: {},
      },
    });
  }

  async #dispatchWelcomeRow(row: EmailSendRecord): Promise<void> {
    const userIdHex = row.userId.toHexString();
    const previewLoop = isPreviewLoopRow(row);
    const context: DispatchRowContext = {
      row,
      userIdHex,
      label: "Welcome email",
      analyticsBase: previewLoop ? { preview_loop: true } : undefined,
    };
    const skip = (reason: string) => this.#skipRow(context, reason);

    const step = findWelcomeStep(row.stepKey);
    if (!step) {
      await skip("Unknown welcome step");
      return;
    }

    const now = new Date();
    const user = await loadWelcomeSequenceUser(row.userId);
    if (!user) {
      await skip("User not found");
      return;
    }

    if (isSyntheticAccount(user.email, user.isSynthetic)) {
      await skip("Synthetic account");
      return;
    }

    // Also stops drips queued for signups made before confirmation existed.
    if (!user.ownsEmail && !previewLoop) {
      await skip("Email not confirmed");
      return;
    }

    if (step.skipIf?.(welcomeUserForSkipIf(user, previewLoop))) {
      await skip("Step skipped by skipIf");
      return;
    }

    if (previewLoop && row.recipientEmail) {
      const capped = await isPreviewLoopOverDailyCap(row.recipientEmail, now);
      if (capped) {
        await deferPreviewLoopDailyCap(row, now);
        logger.info("Welcome email preview loop daily cap reached", {
          rowId: row._id,
          stepKey: row.stepKey,
        });
        return;
      }
    }

    if (isEmailSequenceStopped(user.emailPreferences)) {
      await emailSendRepository.markCanceled(row._id);
      return;
    }

    if (!isAllowlistedRecipient(user.email)) {
      await skip("Recipient not allowlisted");
      return;
    }

    const content = getWelcomeEmailContent(row.stepKey);
    const templateAlias = getWelcomeStepTemplateAlias(row.stepKey);
    const ctaBaseHref = getWelcomeStepCtaBaseHref(row.stepKey);
    if (!content || !templateAlias || !ctaBaseHref) {
      await skip("Missing email template");
      return;
    }

    const { unsubscribe, headers } = resolveUnsubscribe(userIdHex);
    // The reflection pitch opts in with one tap, on a phone, without a login.
    const pitchToken =
      row.stepKey === "weekly-review"
        ? buildUnsubscribeTokenForUser(userIdHex)
        : null;
    const ctaHref = pitchToken
      ? buildReflectionEnableUrl(pitchToken)
      : ctaBaseHref;
    const body = {
      subject: content.subject,
      template: {
        id: templateAlias,
        variables: buildWelcomeResendTemplateVariables({
          ctaUrl: appendWelcomeEmailUtm(ctaHref, row.stepKey),
          unsubscribeUrl: unsubscribe?.httpsUrl ?? "",
          firstName: user.firstName,
          ...(hasReferralPostscript(row.stepKey)
            ? {
                referralUrl: appendWelcomeEmailUtm(
                  referralSettingsHref(),
                  `${row.stepKey}-referral`,
                ),
              }
            : {}),
        }),
      },
    };

    await this.#deliverRow(context, {
      stillSendable: async () => {
        const fresh = await loadWelcomeSequenceUser(row.userId);
        return !!fresh && !isEmailSequenceStopped(fresh.emailPreferences);
      },
      send: {
        idempotencyKey: row._id,
        to: user.email,
        ...body,
        headers,
      },
      ...(previewLoop
        ? { afterSent: () => handlePreviewLoopAfterSend(row, now) }
        : {}),
    });
  }
}

const emailDispatchService = new EmailDispatchService();
export default emailDispatchService;
