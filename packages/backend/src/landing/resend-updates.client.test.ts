import { subscribeToResendUpdates } from "@backend/landing/resend-updates.client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  spyOn,
} from "bun:test";

const email = "visitor@fastmail.com";
const config = {
  kitApiKey: "kit-test",
  resendApiKey: "resend-test",
  segmentId: "segment-test",
};
const kit = (state?: string) =>
  Response.json({ subscribers: state ? [{ state }] : [] });

describe("Resend updates opt-in", () => {
  let request: Mock<typeof fetch>;
  beforeEach(() => {
    request = spyOn(globalThis, "fetch").mockImplementation(async () => {
      throw new Error("unexpected call");
    });
  });
  afterEach(() => request.mockRestore());

  it("creates only a missing contact in the designated segment", async () => {
    request
      .mockResolvedValueOnce(kit())
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        Response.json({ id: "new-contact" }, { status: 201 }),
      );
    expect(await subscribeToResendUpdates(email, config)).toBe(true);
    expect(request.mock.calls[0]?.[0]).toContain("status=all");
    expect(request.mock.calls[2]?.[1]?.body).toBe(
      JSON.stringify({ email, segments: [{ id: config.segmentId }] }),
    );
  });

  it.each(["cancelled", "bounced", "complained", "inactive"])(
    "preserves a legacy %s state",
    async (state) => {
      request.mockResolvedValueOnce(kit(state));
      expect(await subscribeToResendUpdates(email, config)).toBe(false);
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  it("does not reactivate an unsubscribed Resend contact", async () => {
    request
      .mockResolvedValueOnce(kit("active"))
      .mockResolvedValueOnce(
        Response.json({ id: "existing", unsubscribed: true }),
      );
    expect(await subscribeToResendUpdates(email, config)).toBe(false);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("adds an existing subscribed contact to the segment without changing their global status", async () => {
    request
      .mockResolvedValueOnce(kit("active"))
      .mockResolvedValueOnce(
        Response.json({ id: "existing", unsubscribed: false }),
      )
      .mockResolvedValueOnce(Response.json({ id: "existing" }));
    expect(await subscribeToResendUpdates(email, config)).toBe(true);
    expect(request.mock.calls[2]?.[0]).toBe(
      "https://api.resend.com/contacts/existing/segments/segment-test",
    );
    expect(request.mock.calls[2]?.[1]?.body).toBeUndefined();
  });

  it("does not write when a provider fails to return contact status", async () => {
    request
      .mockResolvedValueOnce(kit())
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(subscribeToResendUpdates(email, config)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("fails closed on unexpected legacy results", async () => {
    request.mockResolvedValueOnce(Response.json({}));
    await expect(subscribeToResendUpdates(email, config)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
