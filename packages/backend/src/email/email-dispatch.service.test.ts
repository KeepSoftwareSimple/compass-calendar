import { ObjectId } from "mongodb";
import { RevocationEpisodeKeySchema } from "@core/types/sync/revocation-alert.contracts";
import { hashCancelToken } from "@backend/booking/booking-cancel-token";
import { bookingOperationRepository } from "@backend/booking/booking-operation.repository";
import { type BookingPageRecord } from "@backend/booking/booking-page.record";
import { bookingPageRepository } from "@backend/booking/booking-page.repository";
import { type BookingReservationRecord } from "@backend/booking/booking-reservation.record";
import { bookingReservationRepository } from "@backend/booking/booking-reservation.repository";
import { CONFIG } from "@backend/common/constants/config.constants";
import * as bookingGuestEmail from "@backend/email/booking-guest-email";
import * as bookingHostContext from "@backend/email/booking-host-email.context";
import * as reconnectEmail from "@backend/email/booking-reconnect-email";
import { EmailDispatchService } from "@backend/email/email-dispatch.service";
import { type EmailSendRecord } from "@backend/email/email-send.record";
import { emailSendRepository } from "@backend/email/email-send.repository";
import * as emailClient from "@backend/email/providers/email.client";
import {
  RESERVED_TEST_RECIPIENT_REASON,
  ReservedRecipientError,
} from "@backend/email/providers/reserved-recipient";
import * as welcomeContext from "@backend/email/welcome-sequence.context";
import * as previewLoop from "@backend/email/welcome-sequence.preview-loop";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  setSystemTime,
  spyOn,
} from "bun:test";

const baseRow = (overrides: Partial<EmailSendRecord> = {}): EmailSendRecord => {
  const userId = overrides.userId ?? new ObjectId();
  const stepKey = overrides.stepKey ?? "cmd-k";
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    _id: overrides._id ?? `${userId.toHexString()}:${stepKey}`,
    userId,
    sequence: "welcome",
    stepKey,
    status: "queued",
    sendAt: now,
    attemptCount: overrides.attemptCount ?? 0,
    nextAttemptAt: now,
    lastError: null,
    providerMessageId: null,
    sentAt: null,
    deliveredAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
};

describe("EmailDispatchService", () => {
  const originalProvider = CONFIG.EMAIL_PROVIDER;
  const originalAllowlist = [...CONFIG.EMAIL_ALLOWLIST];
  const originalSyntheticBases = [...CONFIG.SYNTHETIC_JOURNEY_EMAILS];

  beforeEach(() => {
    spyOn(reconnectEmail, "enqueueBookingReconnectAlerts").mockResolvedValue(
      undefined,
    );
    spyOn(emailSendRepository, "isQueued").mockResolvedValue(true);
  });

  afterEach(() => {
    CONFIG.EMAIL_PROVIDER = originalProvider;
    CONFIG.EMAIL_ALLOWLIST = originalAllowlist;
    CONFIG.SYNTHETIC_JOURNEY_EMAILS = originalSyntheticBases;
    mock.restore();
  });

  it("sends reminders to both participants, never for an old revision", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    setSystemTime(new Date("2027-01-07T16:00:00Z"));
    try {
      const userId = new ObjectId();
      const pageId = new ObjectId();
      const token = "fixture-manage-token";
      const booking = {
        _id: new ObjectId(),
        pageId,
        status: "confirmed",
        slotStart: new Date("2027-01-08T16:00:00Z"),
        slotEnd: new Date("2027-01-08T16:30:00Z"),
        createdAt: new Date("2027-01-04T16:00:00Z"),
        lastGuestActionAt: new Date("2027-01-05T18:00:00Z"),
        cancelTokenHash: hashCancelToken(token),
        guestName: "Alex",
        guestEmail: "guest@example.com",
        guestTimeZone: "America/New_York",
      } as BookingReservationRecord;
      const rowFor = (
        kind: "reminder" | "host-reminder",
        reservation = booking,
      ) =>
        baseRow({
          _id: bookingGuestEmail.bookingGuestEmailLedgerId(kind, reservation),
          userId,
          sequence: "booking-guest",
          stepKey: kind,
          sendAt: bookingGuestEmail.bookingGuestEmailSendAt(kind, reservation),
          reservationId: booking._id,
        });
      const stale = rowFor("reminder", {
        ...booking,
        lastGuestActionAt: new Date("2027-01-05T12:00:00Z"),
      });
      const guest = rowFor("reminder");
      const host = rowFor("host-reminder");
      const send = mock(
        async (
          _message: import("@backend/email/providers/email.port").EmailSendInput,
        ) => ({ messageId: "fixture" }),
      );
      spyOn(emailClient, "buildEmailProvider").mockReturnValue({
        send,
        verifyWebhook: () => [],
      });
      spyOn(bookingReservationRepository, "findById").mockResolvedValue(
        booking,
      );
      spyOn(bookingPageRepository, "findById").mockResolvedValue({
        _id: pageId,
        userId,
        enabled: false,
        timeZone: "America/Los_Angeles",
        guestEmails: false,
      } as BookingPageRecord);
      spyOn(
        bookingOperationRepository,
        "findCreateByReservationId",
      ).mockImplementation(
        async () =>
          ({ cancelToken: token }) as NonNullable<
            Awaited<
              ReturnType<
                typeof bookingOperationRepository.findCreateByReservationId
              >
            >
          >,
      );
      spyOn(bookingGuestEmail, "loadBookingReminderHost").mockResolvedValue({
        _id: userId,
        name: "Sam Host",
        firstName: "Sam",
        lastName: "Host",
        email: "host@example.com",
        locale: "en",
      });
      spyOn(emailSendRepository, "markSent").mockResolvedValue(guest);
      const canceled = spyOn(
        emailSendRepository,
        "markCanceled",
      ).mockResolvedValue(null);
      spyOn(emailSendRepository, "claimDue").mockResolvedValue([
        stale,
        guest,
        host,
      ]);

      await new EmailDispatchService().dispatchDue();

      expect(canceled).toHaveBeenCalledWith(stale._id);
      expect(send.mock.calls.map(([msg]) => msg.to)).toEqual([
        "guest@example.com",
        "host@example.com",
      ]);
      for (const [msg] of send.mock.calls) {
        expect(msg.text).toContain(
          `/meet/reschedule/${booking._id}?token=${token}`,
        );
        expect(msg.text).toContain(
          `/meet/cancel/${booking._id}?token=${token}`,
        );
      }
    } finally {
      setSystemTime();
    }
  });

  it("sends skipIf-gated steps for preview loop rows", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.EMAIL_UNSUBSCRIBE_SECRET = "unsub-secret";
    const row = baseRow({
      stepKey: "trial-ending",
      _id: "preview-loop:abc:1:trial-ending",
      previewLoop: true,
      recipientEmail: "founder@example.com",
      previewLoopGeneration: 1,
    });
    const send = mock(async () => ({ messageId: "msg-preview" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(emailSendRepository, "markSent").mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "founder@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    spyOn(previewLoop, "isPreviewLoopOverDailyCap").mockResolvedValue(false);
    spyOn(previewLoop, "handlePreviewLoopAfterSend").mockResolvedValue(
      undefined,
    );
    spyOn(previewLoop, "ensurePreviewLoopEnrollments").mockResolvedValue(
      undefined,
    );

    await new EmailDispatchService().dispatchDue();

    expect(send).toHaveBeenCalled();
  });

  it("skips welcome rows for an address nobody has confirmed", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "typed-by-a-bot@example.com",
      ownsEmail: false,
      billing: undefined,
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Email not confirmed");
    expect(send).not.toHaveBeenCalled();
  });

  it("marks skipIf steps as skipped without calling the provider", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow({ stepKey: "trial-ending" });
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Step skipped by skipIf");
    expect(send).not.toHaveBeenCalled();
  });

  it("marks non-allowlisted recipients as skipped", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = ["allowed@example.com"];
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(
      row._id,
      "Recipient not allowlisted",
    );
  });

  it("skips welcome sends for prod journey plus addresses on configured bases", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.SYNTHETIC_JOURNEY_EMAILS = [
      "lance.essert+prod-journey-google@gmail.com",
    ];
    const row = baseRow();
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "lance.essert+prod-journey-google+journey1730123456789@gmail.com",
      ownsEmail: true,
      billing: undefined,
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Synthetic account");
    expect(send).not.toHaveBeenCalled();
  });

  it("skips welcome sends for configured synthetic journey plus addresses", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.SYNTHETIC_JOURNEY_EMAILS = ["lance.essert@gmail.com"];
    const row = baseRow();
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "lance.essert+journey1730123456789@gmail.com",
      ownsEmail: true,
      billing: undefined,
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Synthetic account");
    expect(send).not.toHaveBeenCalled();
  });

  it("skips welcome sends for keepsoftwaresimple.com inboxes", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "founder@keepsoftwaresimple.com",
      ownsEmail: true,
      isSynthetic: true,
      billing: undefined,
    });
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Synthetic account");
    expect(send).not.toHaveBeenCalled();
  });

  it("skips welcome sends for compasscaltest.invalid journey inboxes", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "runner+journey1@compasscaltest.invalid",
      ownsEmail: true,
      isSynthetic: true,
      billing: undefined,
    });
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, "Synthetic account");
    expect(send).not.toHaveBeenCalled();
  });

  it("passes USER_FIRST_NAME when the user has a first name", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.EMAIL_UNSUBSCRIBE_SECRET = "unsub-secret";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      firstName: "Ada",
      billing: undefined,
    });
    const send = mock(async () => ({ messageId: "provider-123" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "markSent").mockResolvedValue(row);

    await new EmailDispatchService().dispatchDue();

    expect(send.mock.calls[0]?.[0].template?.variables.USER_FIRST_NAME).toBe(
      "Ada",
    );
  });

  it("omits USER_FIRST_NAME when first name is missing or blank", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.EMAIL_UNSUBSCRIBE_SECRET = "unsub-secret";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    const send = mock(async () => ({ messageId: "provider-123" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "markSent").mockResolvedValue(row);

    await new EmailDispatchService().dispatchDue();

    expect(send.mock.calls[0]?.[0].template?.variables).not.toHaveProperty(
      "USER_FIRST_NAME",
    );
  });

  it("marks sent rows with the provider message id", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.EMAIL_UNSUBSCRIBE_SECRET = "unsub-secret";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    const markSent = spyOn(emailSendRepository, "markSent").mockResolvedValue(
      row,
    );
    const send = mock(async () => ({ messageId: "provider-123" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSent).toHaveBeenCalledWith(row._id, "provider-123");
    const sendInput = send.mock.calls[0]?.[0];
    expect(sendInput?.template?.id).toBe("04-cmdk");
    expect(sendInput?.subject).toBe("Welcome to Compass Calendar (0/5)");
    expect(sendInput?.template?.variables.CTA_URL).toContain(
      "utm_source=email",
    );
    expect(sendInput?.template?.variables.CTA_URL).toContain(
      "utm_content=cmd-k",
    );
    expect(sendInput?.template?.variables.UNSUBSCRIBE_URL).toContain("token=");
    expect(sendInput?.headers["List-Unsubscribe"]).toContain("mailto:");
    expect(send.mock.calls[0]?.[0].headers["List-Unsubscribe"]).toContain(
      "https://",
    );
    expect(send.mock.calls[0]?.[0].headers["List-Unsubscribe-Post"]).toBe(
      "List-Unsubscribe=One-Click",
    );
  });

  it("cancels before send when the user unsubscribes after the row was claimed", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(emailSendRepository, "isQueued").mockResolvedValue(true);
    const markCanceled = spyOn(
      emailSendRepository,
      "markCanceled",
    ).mockResolvedValue(row);
    const loadUser = spyOn(welcomeContext, "loadWelcomeSequenceUser");
    loadUser.mockResolvedValueOnce({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    loadUser.mockResolvedValueOnce({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
      emailPreferences: { unsubscribedAt: new Date() },
    });

    await new EmailDispatchService().dispatchDue();

    expect(markCanceled).toHaveBeenCalledWith(row._id);
    expect(send).not.toHaveBeenCalled();
  });

  it("cancels queued rows for unsubscribed users without calling the provider", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    const send = mock(async () => ({ messageId: "msg-1" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markCanceled = spyOn(
      emailSendRepository,
      "markCanceled",
    ).mockResolvedValue(row);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
      emailPreferences: { unsubscribedAt: new Date() },
    });

    await new EmailDispatchService().dispatchDue();

    expect(markCanceled).toHaveBeenCalledWith(row._id);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["an upstream error", "Resend send failed (500): upstream"],
    [
      "a rejected API key",
      'Resend send failed (401): {"statusCode":401,"name":"validation_error","message":"API key is invalid"}',
    ],
  ])("records failure with backoff on %s", async (_label, message) => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    const recordFailure = spyOn(
      emailSendRepository,
      "recordFailure",
    ).mockResolvedValue(row);
    const markSkipped = spyOn(emailSendRepository, "markSkipped");
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: mock(async () => {
        throw new Error(message);
      }),
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(recordFailure).toHaveBeenCalled();
    expect(markSkipped).not.toHaveBeenCalled();
  });

  it("skips the row when the provider rejects the recipient", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "guest@example.com",
      ownsEmail: true,
      billing: undefined,
    });
    const recordFailure = spyOn(emailSendRepository, "recordFailure");
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    const message =
      'Resend send failed (422): {"statusCode":422,"name":"validation_error","message":"Invalid `to` field."}';
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: mock(async () => {
        throw new Error(message);
      }),
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(row._id, message);
    expect(recordFailure).not.toHaveBeenCalled();
  });

  it("skips the row when the guard refuses a test recipient", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const row = baseRow();
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(welcomeContext, "loadWelcomeSequenceUser").mockResolvedValue({
      email: "bounced@resend.dev",
      ownsEmail: true,
      billing: undefined,
    });
    const recordFailure = spyOn(emailSendRepository, "recordFailure");
    const markSkipped = spyOn(
      emailSendRepository,
      "markSkipped",
    ).mockResolvedValue(row);
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send: mock(async () => {
        throw new ReservedRecipientError();
      }),
      verifyWebhook: () => [],
    });

    await new EmailDispatchService().dispatchDue();

    expect(markSkipped).toHaveBeenCalledWith(
      row._id,
      RESERVED_TEST_RECIPIENT_REASON,
    );
    expect(recordFailure).not.toHaveBeenCalled();
  });

  it("sends the reconnect alert only to the host while the exact episode is relevant", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_ALLOWLIST = [];
    const userId = new ObjectId();
    const episodeId = "6d8af34b-c25a-4e45-bd62-db9d4b2ada40";
    const row = baseRow({
      userId,
      sequence: "booking-reconnect",
      stepKey: "authorization-revoked",
      _id: `booking-reconnect:${episodeId}`,
      reconnectEpisode: RevocationEpisodeKeySchema.parse({
        tenantId: userId.toHexString(),
        principalId: userId.toHexString(),
        connectionId: new ObjectId().toHexString(),
        episodeId,
      }),
    });
    const host = { email: "host@example.com", firstName: "Host" };
    spyOn(reconnectEmail, "loadReconnectAlertHost").mockResolvedValue(
      host as Awaited<ReturnType<typeof reconnectEmail.loadReconnectAlertHost>>,
    );
    const relevant = spyOn(
      reconnectEmail,
      "bookingReconnectStillRequired",
    ).mockResolvedValue(true);
    const send = mock(async () => ({ messageId: "msg-reconnect" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(emailSendRepository, "markSent").mockResolvedValue(row);
    await new EmailDispatchService().dispatchDue();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: host.email,
        idempotencyKey: row._id,
        subject: expect.stringContaining("Reconnect"),
      }),
    );
    expect(relevant).toHaveBeenCalledWith(row.reconnectEpisode);
    relevant.mockResolvedValue(false);
    const canceled = spyOn(
      emailSendRepository,
      "markCanceled",
    ).mockResolvedValue(row);
    await new EmailDispatchService().dispatchDue();
    expect(canceled).toHaveBeenCalledWith(row._id);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("cancels booking-host rows when the host opted out without calling the provider", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    const reservationId = new ObjectId();
    const row = baseRow({
      sequence: "booking-host",
      stepKey: "booked",
      _id: `booking-host:${reservationId.toHexString()}:1:booked`,
      reservationId,
    });
    const send = mock(async () => ({ messageId: "msg-booking" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    const markCanceled = spyOn(
      emailSendRepository,
      "markCanceled",
    ).mockResolvedValue(row);
    spyOn(
      bookingHostContext,
      "loadBookingHostEmailDispatchContext",
    ).mockResolvedValue({
      user: {
        email: "host@example.com",
        firstName: "Host",
        emailPreferences: { bookingHostEmailDisabledAt: new Date() },
      },
      reservation: {
        guestName: "Alex",
        guestEmail: "alex@example.com",
        notes: null,
        guestTimeZone: "America/New_York",
        slotStart: new Date(),
        slotEnd: new Date(),
      },
      page: { timeZone: "America/Los_Angeles", durationMinutes: 30 },
      durationMinutes: 30,
      conference: "meet",
      openInCompassUrl: "https://app.compasscalendar.com/week/2026-10-24",
    });

    await new EmailDispatchService().dispatchDue();

    expect(markCanceled).toHaveBeenCalledWith(row._id);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends inline booking-host email content through the provider", async () => {
    CONFIG.EMAIL_PROVIDER = "log";
    CONFIG.EMAIL_UNSUBSCRIBE_SECRET = "unsub-secret";
    const reservationId = new ObjectId();
    const row = baseRow({
      sequence: "booking-host",
      stepKey: "cancelled",
      _id: `booking-host:${reservationId.toHexString()}:1:cancelled`,
      reservationId,
    });
    const send = mock(async () => ({ messageId: "msg-booking-cancel" }));
    spyOn(emailClient, "buildEmailProvider").mockReturnValue({
      send,
      verifyWebhook: () => [],
    });
    spyOn(emailSendRepository, "claimDue").mockResolvedValue([row]);
    spyOn(emailSendRepository, "markSent").mockResolvedValue(row);
    spyOn(
      bookingHostContext,
      "loadBookingHostEmailDispatchContext",
    ).mockResolvedValue({
      user: {
        email: "host@example.com",
        firstName: "Host",
      },
      reservation: {
        guestName: "Alex",
        guestEmail: "alex@example.com",
        notes: "Notes",
        guestTimeZone: "America/New_York",
        slotStart: new Date("2026-10-24T17:00:00.000Z"),
        slotEnd: new Date("2026-10-24T17:30:00.000Z"),
      },
      page: { timeZone: "America/Los_Angeles", durationMinutes: 30 },
      durationMinutes: 30,
      conference: "none",
      openInCompassUrl: "https://app.compasscalendar.com/week/2026-10-24",
    });

    await new EmailDispatchService().dispatchDue();

    expect(send).toHaveBeenCalledTimes(1);
    const payload = send.mock.calls[0]?.[0] as {
      subject?: string;
      html?: string;
      text?: string;
    };
    expect(payload.subject).toContain("cancelled");
    expect(payload.html).toContain("Turn off booking alert emails");
    expect(payload.text).toContain("Alex");
  });
});
