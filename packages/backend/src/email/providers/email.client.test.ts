import { buildEmailProvider } from "@backend/email/providers/email.client";
import { createLogEmailProvider } from "@backend/email/providers/log.provider";
import { ReservedRecipientError } from "@backend/email/providers/reserved-recipient";
import { describe, expect, it, spyOn } from "bun:test";

describe("email provider factory", () => {
  const resendEnv = {
    EMAIL_PROVIDER: "resend" as const,
    EMAIL_API_KEY: "re_test_key",
    EMAIL_FROM: "Compass <hello@mail.compasscalendar.com>",
    EMAIL_WEBHOOK_SECRET: "whsec_test",
    EMAIL_UNSUBSCRIBE_SECRET: "unsub-secret",
  };

  it("returns the log adapter when no API key is configured", () => {
    const provider = buildEmailProvider({
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: undefined,
      EMAIL_FROM: "Compass <hello@mail.compasscalendar.com>",
      EMAIL_WEBHOOK_SECRET: "whsec_test",
      EMAIL_UNSUBSCRIBE_SECRET: "unsub-secret",
    });

    expect(provider.verifyWebhook(Buffer.from("{}"), {})).toEqual([]);
  });

  it("returns the resend adapter when an API key is configured", () => {
    const provider = buildEmailProvider(resendEnv);

    expect(() => provider.verifyWebhook(Buffer.from("{}"), {})).toThrow(
      "Svix signature headers",
    );
  });

  it("sends replies to Tyler's Compass inbox without changing the sender", async () => {
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ id: "re_test" }), { status: 200 }),
    );
    try {
      const provider = buildEmailProvider(resendEnv);
      await provider.send({
        idempotencyKey: "user-1:welcome-1",
        to: "uptime-guest@mail.compasscalendar.com",
        subject: "Hello",
        html: "<p>Hi</p>",
        text: "Hi",
        headers: {},
      });
      const payload = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
      expect(payload.from).toBe(
        "Tyler from Compass <hello@mail.compasscalendar.com>",
      );
      expect(payload.reply_to).toBe("tyler@compasscalendar.com");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("refuses test recipients before calling Resend", async () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    try {
      const provider = buildEmailProvider(resendEnv);

      await expect(
        provider.send({
          idempotencyKey: "email-confirmation:probe",
          to: "bounced@resend.dev",
          subject: "Hello",
          html: "<p>Hi</p>",
          text: "Hi",
          headers: {},
        }),
      ).rejects.toBeInstanceOf(ReservedRecipientError);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("log email provider", () => {
  it("returns a message id without network access", async () => {
    const provider = createLogEmailProvider();
    const result = await provider.send({
      idempotencyKey: "user-1:welcome-1",
      to: "guest@example.com",
      subject: "Hello",
      html: "<p>Hi</p>",
      text: "Hi",
      headers: {},
    });

    expect(result.messageId).toMatch(/^log-/);
  });

  it("returns a message id for template sends without network access", async () => {
    const provider = createLogEmailProvider();
    const result = await provider.send({
      idempotencyKey: "user-1:welcome-1",
      to: "guest@example.com",
      headers: {},
      template: {
        id: "compass-welcome",
        variables: { CTA_URL: "https://app.example.com", UNSUBSCRIBE_URL: "" },
      },
    });

    expect(result.messageId).toMatch(/^log-/);
  });
});
