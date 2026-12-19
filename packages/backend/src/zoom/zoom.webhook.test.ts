import {
  verifyZoomWebhook,
  zoomUrlValidationResponse,
} from "@backend/zoom/zoom.webhook";
import { describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";

const secret = "webhook-secret";
const body = Buffer.from(JSON.stringify({ event: "app_deauthorized" }));
const now = 1_766_000_000_000;
const timestamp = String(Math.floor(now / 1000));
const sign = (ts: string, raw: Buffer) =>
  `v0=${createHmac("sha256", secret)
    .update(`v0:${ts}:${raw.toString("utf8")}`)
    .digest("hex")}`;

describe("verifyZoomWebhook", () => {
  it("accepts Zoom's signature over the raw body", () => {
    expect(
      verifyZoomWebhook(secret, body, sign(timestamp, body), timestamp, now),
    ).toBe(true);
  });

  it("rejects a changed body", () => {
    const tampered = Buffer.from(JSON.stringify({ event: "other" }));
    expect(
      verifyZoomWebhook(
        secret,
        tampered,
        sign(timestamp, body),
        timestamp,
        now,
      ),
    ).toBe(false);
  });

  it("rejects an old timestamp", () => {
    const old = String(Math.floor(now / 1000) - 10 * 60);
    expect(verifyZoomWebhook(secret, body, sign(old, body), old, now)).toBe(
      false,
    );
  });

  it("rejects missing headers", () => {
    expect(verifyZoomWebhook(secret, body, undefined, timestamp, now)).toBe(
      false,
    );
  });
});

describe("zoomUrlValidationResponse", () => {
  it("echoes the plain token with its HMAC", () => {
    expect(zoomUrlValidationResponse(secret, "abc")).toEqual({
      plainToken: "abc",
      encryptedToken: createHmac("sha256", secret).update("abc").digest("hex"),
    });
  });
});
