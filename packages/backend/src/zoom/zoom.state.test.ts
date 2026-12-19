import { createZoomState, readZoomState } from "@backend/zoom/zoom.service";
import { describe, expect, it } from "bun:test";

const secret = "client-secret";
const userId = "64b7f0f0f0f0f0f0f0f0f0f0";
const now = 1_766_000_000_000;

describe("Zoom OAuth state", () => {
  it("round-trips the host's id", () => {
    const state = createZoomState(secret, userId, now);
    expect(readZoomState(secret, state, now)?.toHexString()).toBe(userId);
  });

  it("rejects a state signed with another secret", () => {
    const state = createZoomState("other", userId, now);
    expect(readZoomState(secret, state, now)).toBeNull();
  });

  it("rejects a state with a swapped user id", () => {
    const [, expiresAt, signature] = createZoomState(secret, userId, now).split(
      ".",
    );
    const forged = `64b7f0f0f0f0f0f0f0f0f0f1.${expiresAt}.${signature}`;
    expect(readZoomState(secret, forged, now)).toBeNull();
  });

  it("rejects an expired state", () => {
    const state = createZoomState(secret, userId, now);
    expect(readZoomState(secret, state, now + 16 * 60 * 1000)).toBeNull();
  });
});
