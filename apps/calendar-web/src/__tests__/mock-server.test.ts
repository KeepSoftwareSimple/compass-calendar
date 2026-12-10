import { expect, it } from "bun:test";

it("rejects an unhandled fetch before it reaches the network", async () => {
  const url = "https://unhandled-request.invalid/";
  await expect(fetch(url)).rejects.toThrow(
    `[MSW] Unhandled request: GET ${url}`,
  );
});
