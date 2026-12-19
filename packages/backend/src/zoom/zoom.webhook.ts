import { z } from "zod/v4";
import { createHmac, timingSafeEqual } from "node:crypto";

// Zoom signs `v0:{timestamp}:{raw body}`; older timestamps are replays.
const MAX_WEBHOOK_AGE_MS = 5 * 60 * 1000;

const hmacHex = (secret: string, message: string) =>
  createHmac("sha256", secret).update(message).digest("hex");

export function verifyZoomWebhook(
  secret: string,
  rawBody: Buffer,
  signature: string | undefined,
  timestamp: string | undefined,
  now = Date.now(),
): boolean {
  if (!signature || !timestamp) {
    return false;
  }
  const sentAtMs = Number(timestamp) * 1000;
  if (
    !Number.isFinite(sentAtMs) ||
    Math.abs(now - sentAtMs) > MAX_WEBHOOK_AGE_MS
  ) {
    return false;
  }
  const expected = Buffer.from(
    `v0=${hmacHex(secret, `v0:${timestamp}:${rawBody.toString("utf8")}`)}`,
  );
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export const ZoomWebhookEventSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("endpoint.url_validation"),
    payload: z.object({ plainToken: z.string().min(1) }),
  }),
  z.object({
    event: z.literal("app_deauthorized"),
    payload: z.object({ user_id: z.string().min(1) }),
  }),
]);

/** Zoom's challenge when the event URL is saved or re-checked. */
export const zoomUrlValidationResponse = (
  secret: string,
  plainToken: string,
) => ({ plainToken, encryptedToken: hmacHex(secret, plainToken) });
