import { isHttpOrHttpsUrl, toHttpOrHttpsHref } from "@core/util/safe-http-url";

describe("safe-http-url", () => {
  it("accepts http and https URLs", () => {
    expect(isHttpOrHttpsUrl("https://example.com/path")).toBe(true);
    expect(isHttpOrHttpsUrl("http://localhost:3000/meet")).toBe(true);
    expect(toHttpOrHttpsHref("https://meet.google.com/abc")).toBe(
      "https://meet.google.com/abc",
    );
  });

  it("rejects non-http schemes and invalid URLs", () => {
    expect(isHttpOrHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpOrHttpsUrl("data:text/html,hi")).toBe(false);
    expect(isHttpOrHttpsUrl("not a url")).toBe(false);
    expect(toHttpOrHttpsHref("javascript:alert(1)")).toBeUndefined();
  });
});
