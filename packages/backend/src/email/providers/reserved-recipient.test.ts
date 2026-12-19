import { type EmailProvider } from "@backend/email/providers/email.port";
import {
  isReservedTestRecipient,
  RESERVED_TEST_RECIPIENT_REASON,
  ReservedRecipientError,
  withReservedRecipientGuard,
} from "@backend/email/providers/reserved-recipient";
import { describe, expect, it, mock } from "bun:test";

describe("isReservedTestRecipient", () => {
  it.each([
    "bounced@resend.dev",
    "Delivered@Resend.dev",
    "probe.1.normal.2@compasscaltest.invalid",
    "someone@anything.test",
    "someone@corp.example",
    "root@localhost",
    "printer@office.local",
    "guest@example.com",
    "guest@example.net",
    "guest@mail.example.org",
    "user@intranet",
    "user@example.com.",
  ])("refuses %s", (email) => {
    expect(isReservedTestRecipient(email)).toBe(true);
  });

  it.each([
    "person@gmail.com",
    "p.e.r.s.o.n@gmail.com",
    "uptime-guest@mail.compasscalendar.com",
    "someone@notexample.com",
    "someone@example.co",
    "someone@testing.io",
    "someone@resend.com",
    "no-at-sign",
    "trailing@",
  ])("lets %s through", (email) => {
    expect(isReservedTestRecipient(email)).toBe(false);
  });
});

describe("withReservedRecipientGuard", () => {
  const inner = (): EmailProvider => ({
    send: mock(async () => ({ messageId: "msg-1" })),
    verifyWebhook: mock(() => []),
  });
  const input = (to: string) => ({
    idempotencyKey: "row-1",
    to,
    subject: "Hi",
    html: "<p>Hi</p>",
    text: "Hi",
    headers: {},
  });

  it("never hands a reserved recipient to the provider", async () => {
    const provider = inner();
    const guarded = withReservedRecipientGuard(provider);

    const sending = guarded.send(input("bounced@resend.dev"));

    await expect(sending).rejects.toBeInstanceOf(ReservedRecipientError);
    await expect(sending).rejects.toThrow(RESERVED_TEST_RECIPIENT_REASON);
    expect(provider.send).not.toHaveBeenCalled();
  });

  it("keeps the address out of the error message", async () => {
    const guarded = withReservedRecipientGuard(inner());

    const error = await guarded
      .send(input("secret-probe@compasscaltest.invalid"))
      .catch((caught: unknown) => caught);

    expect(String(error)).not.toContain("secret-probe");
  });

  it("sends real recipients unchanged", async () => {
    const provider = inner();
    const guarded = withReservedRecipientGuard(provider);

    await expect(guarded.send(input("person@gmail.com"))).resolves.toEqual({
      messageId: "msg-1",
    });
    expect(provider.send).toHaveBeenCalledWith(input("person@gmail.com"));
  });

  it("passes webhooks through", () => {
    const provider = inner();
    const guarded = withReservedRecipientGuard(provider);

    guarded.verifyWebhook(Buffer.from("{}"), {});

    expect(provider.verifyWebhook).toHaveBeenCalled();
  });
});
