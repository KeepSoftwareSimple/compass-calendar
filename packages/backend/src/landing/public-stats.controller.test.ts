import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { describe, expect, it, mock } from "bun:test";

const getPublicLandingStats = mock(() =>
  Promise.resolve({ signups: 1073, events: 9000 }),
);

mock.module("@backend/landing/public-stats.service", () => ({
  getPublicLandingStats,
  resetPublicStatsCacheForTests: () => {},
}));

const { getPublicStats } = await import(
  "@backend/landing/public-stats.controller"
);

describe("GET /api/public/stats", () => {
  it("returns signups and events without PII", async () => {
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

    await getPublicStats({} as Request, res);

    expect(captured).toEqual({
      status: Status.OK,
      body: { signups: 1073, events: 9000 },
    });
    expect(getPublicLandingStats).toHaveBeenCalledTimes(1);
  });
});
