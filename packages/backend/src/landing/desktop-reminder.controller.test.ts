import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { CONFIG } from "@backend/common/constants/config.constants";
import { requestDesktopReminder } from "@backend/landing/desktop-reminder.controller";
import { renderDesktopReminderEmail } from "@backend/landing/desktop-reminder.email";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  spyOn,
} from "bun:test";

const post = async (body: unknown) => {
  const captured: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      captured.status = code;
      return res;
    },
    json(payload: unknown) {
      captured.body = payload;
      return res;
    },
  } as unknown as Response;
  await requestDesktopReminder({ body } as Request, res);
  return captured;
};

describe("POST /api/landing/desktop-reminder", () => {
  const originalKey = CONFIG.KIT_API_KEY;
  const originalMarketingKey = CONFIG.RESEND_UPDATES_API_KEY;
  const originalMarketingSegment = CONFIG.RESEND_UPDATES_SEGMENT_ID;
  const originalAllowlist = CONFIG.EMAIL_ALLOWLIST;
  const originalProvider = CONFIG.EMAIL_PROVIDER;
  const originalApiKey = CONFIG.EMAIL_API_KEY;
  const originalFrom = CONFIG.EMAIL_FROM;
  const originalWebhook = CONFIG.EMAIL_WEBHOOK_SECRET;
  let fetchSpy: Mock<typeof fetch>;

  beforeEach(() => {
    CONFIG.KIT_API_KEY = "kit-test-key";
    CONFIG.RESEND_UPDATES_API_KEY = undefined;
    CONFIG.RESEND_UPDATES_SEGMENT_ID = undefined;
    CONFIG.EMAIL_ALLOWLIST = [];
    CONFIG.EMAIL_PROVIDER = "resend";
    CONFIG.EMAIL_API_KEY = "reminder-test-key";
    CONFIG.EMAIL_FROM = "test@example.com";
    CONFIG.EMAIL_WEBHOOK_SECRET = "reminder-test-secret";
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      url === "https://api.resend.com/emails"
        ? Response.json({ id: "email-id" })
        : Response.json({ subscriber: { id: 1 } }, { status: 201 }),
    );
  });

  afterEach(() => {
    CONFIG.KIT_API_KEY = originalKey;
    CONFIG.RESEND_UPDATES_API_KEY = originalMarketingKey;
    CONFIG.RESEND_UPDATES_SEGMENT_ID = originalMarketingSegment;
    CONFIG.EMAIL_ALLOWLIST = originalAllowlist;
    CONFIG.EMAIL_PROVIDER = originalProvider;
    CONFIG.EMAIL_API_KEY = originalApiKey;
    CONFIG.EMAIL_FROM = originalFrom;
    CONFIG.EMAIL_WEBHOOK_SECRET = originalWebhook;
    fetchSpy.mockRestore();
  });

  it("adds the visitor to Kit only when they opt in", async () => {
    const result = await post({
      email: "  Visitor@Fastmail.com ",
      updates: true,
    });

    expect(result).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: true },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [url, init] = fetchSpy.mock.calls[1] ?? [];
    expect(url).toBe("https://api.kit.com/v4/subscribers");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      "X-Kit-Api-Key": "kit-test-key",
    });
    expect(init?.body).toBe(
      JSON.stringify({ email_address: "visitor@fastmail.com" }),
    );
  });

  it("rejects a malformed address without calling Kit", async () => {
    const result = await post({ email: "not-an-email" });

    expect(result).toEqual({
      status: Status.BAD_REQUEST,
      body: { error: "invalid_email" },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses reserved test domains without sending", async () => {
    const result = await post({ email: "probe@compasscaltest.invalid" });

    expect(result).toEqual({
      status: Status.BAD_REQUEST,
      body: { error: "invalid_email" },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the reminder without subscribing the visitor", async () => {
    const result = await post({ email: "visitor@fastmail.com" });

    expect(result).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: false },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails");
  });

  it("sends the reminder when Kit is unconfigured", async () => {
    CONFIG.KIT_API_KEY = undefined;

    const result = await post({ email: "visitor@fastmail.com", updates: true });

    expect(result).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: false },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not call either marketing provider without an explicit opt-in", async () => {
    CONFIG.RESEND_UPDATES_API_KEY = "resend-marketing-key";
    CONFIG.RESEND_UPDATES_SEGMENT_ID = "d331f973-7a9a-45f6-807d-74da321ee603";
    expect(
      await post({ email: "visitor@fastmail.com", updates: false }),
    ).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: false },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not fall back to writing to Kit when the cutover is misconfigured", async () => {
    CONFIG.RESEND_UPDATES_API_KEY = "resend-marketing-key";
    expect(
      await post({ email: "visitor@fastmail.com", updates: true }),
    ).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: false },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("reports updates opt-in failure without retrying the reminder", async () => {
    fetchSpy
      .mockResolvedValueOnce(Response.json({ id: "email-id" }))
      .mockResolvedValueOnce(new Response("{}", { status: 401 }));

    const result = await post({ email: "visitor@fastmail.com", updates: true });

    expect(result).toEqual({
      status: Status.OK,
      body: { ok: true, updatesSubscribed: false },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("does not subscribe when sending the reminder fails", async () => {
    fetchSpy.mockResolvedValueOnce(new Response("{}", { status: 500 }));

    const result = await post({ email: "visitor@fastmail.com", updates: true });

    expect(result.status).toBe(Status.BAD_GATEWAY);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not opt in or claim a reminder was sent when delivery is restricted", async () => {
    CONFIG.EMAIL_ALLOWLIST = ["team@example.com"];

    const result = await post({ email: "visitor@fastmail.com", updates: true });

    expect(result.status).toBe(Status.SERVICE_UNAVAILABLE);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("renderDesktopReminderEmail", () => {
  it("links to the calendar on the configured frontend", () => {
    const email = renderDesktopReminderEmail(
      "https://www.compasscalendar.com/",
    );

    expect(email.subject).toBe("Your link to Compass Calendar");
    expect(email.text).toContain(
      "Open Compass: https://www.compasscalendar.com/week?utm_source=email&utm_medium=email&utm_campaign=desktop-reminder",
    );
    expect(email.html).toContain(
      'href="https://www.compasscalendar.com/week?utm_source=email&amp;utm_medium=email&amp;utm_campaign=desktop-reminder"',
    );
  });
});
