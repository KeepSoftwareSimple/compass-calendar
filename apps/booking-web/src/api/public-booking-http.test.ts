import {
  PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS,
  publicBookingHttp,
} from "@booking-web/api/public-booking-http";
import { HttpResponse, http } from "msw";
import { Status } from "@core/errors/status.codes";
import { server } from "@web/__tests__/__mocks__/server/mock.server";
import { ENV_WEB } from "@web/common/constants/env.constants";
import { afterEach, describe, expect, it, setSystemTime } from "bun:test";

const PATH = "/booking/pages/tylerdane";

function countRequests(status: number = Status.OK) {
  const counter = { calls: 0 };
  server.use(
    http.get(`${ENV_WEB.API_BASEURL}${PATH}`, () => {
      counter.calls += 1;
      return HttpResponse.json({ call: counter.calls }, { status });
    }),
  );
  return counter;
}

afterEach(() => {
  globalThis.__compassBookingPrefetch?.clear();
  setSystemTime();
});

describe("publicBookingHttp.prefetch", () => {
  it("lets the first get of the same URL take the early response", async () => {
    const counter = countRequests();

    publicBookingHttp.prefetch(PATH);
    const first = await publicBookingHttp.get<{ call: number }>(PATH);
    const second = await publicBookingHttp.get<{ call: number }>(PATH);

    expect(first.call).toBe(1);
    expect(second.call).toBe(2);
    expect(counter.calls).toBe(2);
  });

  it("does not serve another URL's response", async () => {
    const counter = countRequests();
    server.use(
      http.get(`${ENV_WEB.API_BASEURL}${PATH}/slots`, () =>
        HttpResponse.json({ slots: [] }, { status: Status.OK }),
      ),
    );

    publicBookingHttp.prefetch(`${PATH}/slots`);
    await publicBookingHttp.get(PATH);

    expect(counter.calls).toBe(1);
    expect(globalThis.__compassBookingPrefetch?.size).toBe(1);
  });

  it("asks again when the early response is too old to trust", async () => {
    const counter = countRequests();
    const start = new Date("2026-12-19T12:00:00.000Z");
    setSystemTime(start);

    publicBookingHttp.prefetch(PATH);
    setSystemTime(
      new Date(start.getTime() + PUBLIC_BOOKING_PREFETCH_MAX_AGE_MS + 1),
    );
    const response = await publicBookingHttp.get<{ call: number }>(PATH);

    expect(counter.calls).toBe(2);
    expect(response.call).toBe(2);
  });

  it("passes a failed early request on to the page that takes it", async () => {
    countRequests(Status.NOT_FOUND);

    publicBookingHttp.prefetch(PATH);

    await expect(publicBookingHttp.get(PATH)).rejects.toThrow(
      "with status 404",
    );
  });
});
