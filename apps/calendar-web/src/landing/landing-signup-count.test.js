import {
  createSignupCountReader,
  formatSignupCountLine,
} from "@web/landing/signup-count";
import { expect, spyOn, test } from "bun:test";

test("formats the signup count line", () => {
  expect(formatSignupCountLine(1204)).toBe(
    "1,204 people have signed up for Compass",
  );
  expect(formatSignupCountLine(null)).toBe("Signup count unavailable.");
});

test("shares in-flight readings and rate-limits retries", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(1000);
  let finish;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  try {
    const read = createSignupCountReader("https://api.example/api");
    const first = read();
    const second = read();
    expect(request).toHaveBeenCalledWith(
      "https://api.example/api/public/signup-count",
      expect.objectContaining({ credentials: "omit" }),
    );
    expect(request).toHaveBeenCalledTimes(1);
    finish(Response.json({ count: 99 }));
    expect(await first).toBe(99);
    expect(await second).toBe(99);
    clock.mockReturnValue(601_000);
    finish = undefined;
    request.mockResolvedValue(Response.json({ count: 100 }));
    expect(await read()).toBe(100);
    expect(request).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(1_201_000);
    request.mockRejectedValue(new Error("offline"));
    expect(await read()).toBe(null);
    expect(formatSignupCountLine(null)).toBe("Signup count unavailable.");
  } finally {
    request.mockRestore();
    clock.mockRestore();
  }
});
