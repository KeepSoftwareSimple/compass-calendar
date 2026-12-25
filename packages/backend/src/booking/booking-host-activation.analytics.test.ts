import { ObjectId } from "mongodb";
import { mockEnv } from "@backend/__tests__/helpers/mock.setup";
import {
  captureBookingHostActivation,
  hostBookingEventProperties,
  hostEmailBookingFlag,
} from "@backend/booking/booking-host-activation.analytics";
import { afterEach, expect, it, mock } from "bun:test";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

it("attributes normal and recovered confirmations to the host only", async () => {
  using _env = mockEnv({
    POSTHOG_KEY: "phc_test",
    POSTHOG_HOST: "https://ph.example.test",
  });
  const bodies: unknown[] = [];
  globalThis.fetch = (async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  const userId = new ObjectId();
  const properties = mock(
    async (_hostId: string, guestEmail: string | undefined) =>
      hostBookingEventProperties(
        { email: "host@example.com", isSynthetic: true },
        guestEmail,
      ),
  );
  const current = {
    userId,
    kind: "create",
    status: "confirmed",
    guestEmail: "guest@example.com",
    cancelToken: "test-token",
    reservationId: new ObjectId(),
  } as const;
  await captureBookingHostActivation(
    { status: "pending" },
    current,
    properties,
  );
  await captureBookingHostActivation({ status: "failed" }, current, properties);
  for (const body of bodies) {
    expect(body).toMatchObject({
      event: "booking_host_received_booking",
      distinct_id: userId.toHexString(),
      properties: {
        environment: "test",
        is_synthetic: true,
        is_host_email_booking: false,
      },
    });
    expect(JSON.stringify(body)).not.toMatch(
      /guest@example\.com|host@example\.com|test-token|reservationId/,
    );
  }
  expect(bodies).toHaveLength(2);
  await captureBookingHostActivation(
    { status: "pending" },
    { ...current, guestEmail: " HOST@EXAMPLE.COM " },
    properties,
  );
  expect(bodies[2]).toMatchObject({
    properties: { is_host_email_booking: true },
  });
  await captureBookingHostActivation(
    { status: "pending" },
    { ...current, guestEmail: undefined },
    properties,
  );
  expect(bodies[3]).toMatchObject({ properties: { is_synthetic: true } });
  expect(bodies[3]).not.toMatchObject({
    properties: { is_host_email_booking: false },
  });
  expect(bodies[3]).not.toMatchObject({
    properties: { is_host_email_booking: true },
  });
  expect(JSON.stringify(bodies)).not.toMatch(
    /guest@example\.com|host@example\.com|HOST@EXAMPLE\.COM|test-token|reservationId/,
  );
});

it("skips unpaid, repeat and non-create transitions", async () => {
  using _env = mockEnv({ POSTHOG_KEY: "phc_test" });
  const properties = mock(async () => ({}));
  const userId = new ObjectId();
  await captureBookingHostActivation(
    { status: "pending" },
    { userId, kind: "create", status: "awaiting_payment" },
    properties,
  );
  await captureBookingHostActivation(
    { status: "confirmed" },
    { userId, kind: "create", status: "confirmed" },
    properties,
  );
  await captureBookingHostActivation(
    { status: "pending" },
    { userId, kind: "reschedule", status: "confirmed" },
    properties,
  );
  expect(properties).not.toHaveBeenCalled();
});

it("only classifies a booking when both addresses are known, without exposing them", () => {
  const host = {
    email: "Host@Example.com",
    identities: [
      {
        provider: "google" as const,
        subjectId: "subject",
        email: "alias@example.com",
        linkedAt: new Date(),
      },
    ],
  };
  expect(hostEmailBookingFlag(host, "  host@example.com ")).toBe(true);
  expect(hostEmailBookingFlag(host, "ALIAS@EXAMPLE.COM")).toBe(true);
  expect(hostEmailBookingFlag(host, "guest@example.com")).toBe(false);
  expect(hostEmailBookingFlag(host, undefined)).toBeUndefined();
  expect(hostEmailBookingFlag(host, "   ")).toBeUndefined();
  expect(hostEmailBookingFlag(null, "guest@example.com")).toBeUndefined();
  expect(
    hostEmailBookingFlag({ email: "   " }, "guest@example.com"),
  ).toBeUndefined();
});
