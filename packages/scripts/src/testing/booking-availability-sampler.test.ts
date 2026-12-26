import { expect, it } from "bun:test";

it("tests the staging-only availability sampler without network access", () => {
  const result = Bun.spawnSync(
    ["python3", "self-host/uptime/booking_availability_sampler_test.py"],
    {
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      stderr: "pipe",
      stdout: "pipe",
    },
  );
  if (result.exitCode !== 0) {
    throw new Error(new TextDecoder().decode(result.stderr));
  }
  expect(result.exitCode).toBe(0);
});
