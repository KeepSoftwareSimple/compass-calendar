import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { describe, expect, it, mock } from "bun:test";

const getLifetimeSignupCount = mock(() => Promise.resolve(42));
const getPublicLandingStats = mock(() =>
  Promise.resolve({ signups: 1073, events: 9000 }),
);

mock.module("@backend/landing/signup-count.service", () => ({
  getLifetimeSignupCount,
  getPublicLandingStats,
  resetSignupCountCacheForTests: () => {},
}));

const { getPublicSignupCount, getPublicStats } = await import(
  "@backend/landing/signup-count.controller"
);

function captureJson(handler: (req: Request, res: Response) => Promise<void>) {
  return async () => {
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
    await handler({} as Request, res);
    return captured;
  };
}

describe("GET /api/public/signup-count", () => {
  it("returns only a count", async () => {
    const captured = await captureJson(getPublicSignupCount)();
    expect(captured).toEqual({ status: Status.OK, body: { count: 42 } });
    expect(getLifetimeSignupCount).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/public/stats", () => {
  it("returns signups and events without PII", async () => {
    const captured = await captureJson(getPublicStats)();
    expect(captured).toEqual({
      status: Status.OK,
      body: { signups: 1073, events: 9000 },
    });
    expect(getPublicLandingStats).toHaveBeenCalledTimes(1);
  });
});
