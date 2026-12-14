import { type Request, type Response } from "express";
import { Status } from "@core/errors/status.codes";
import { describe, expect, it, mock } from "bun:test";

const getLifetimeSignupCount = mock(() => Promise.resolve(42));

mock.module("@backend/landing/signup-count.service", () => ({
  getLifetimeSignupCount,
  resetSignupCountCacheForTests: () => {},
}));

const { getPublicSignupCount } = await import(
  "@backend/landing/signup-count.controller"
);

describe("GET /api/public/signup-count", () => {
  it("returns only a count", async () => {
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

    await getPublicSignupCount({} as Request, res);

    expect(captured).toEqual({ status: Status.OK, body: { count: 42 } });
    expect(getLifetimeSignupCount).toHaveBeenCalledTimes(1);
  });
});
