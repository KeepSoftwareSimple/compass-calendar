import { createPublicStatsReader } from "@web/landing/public-stats";
import { expect, spyOn, test } from "bun:test";

test("shares in-flight readings for /api/public/stats", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(1000);
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
    const read = createPublicStatsReader("https://api.example/api");
    const first = read();
    const second = read();
    expect(request).toHaveBeenCalledWith(
      "https://api.example/api/public/stats",
      expect.objectContaining({ credentials: "omit" }),
    );
    expect(request).toHaveBeenCalledTimes(1);
    finish(Response.json({ signups: 10, events: 20 }));
    expect(await first).toEqual({ signups: 10, events: 20 });
    expect(await second).toEqual({ signups: 10, events: 20 });
  } finally {
    request.mockRestore();
    clock.mockRestore();
  }
});
