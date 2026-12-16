import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

// Better Stack keyword monitors: ops/uptime/main.tf locals.pages.Homepage
const UPTIME_HOMEPAGE_KEYWORDS: Record<string, string[]> = {
  "/": ['id="open-calendar"'],
};

describe("landing homepage uptime keywords", () => {
  const indexHtml = readFileSync(`${import.meta.dir}/index.html`, "utf8");

  it("keeps each Homepage monitor keyword in index.html source", () => {
    for (const keyword of UPTIME_HOMEPAGE_KEYWORDS["/"]) {
      expect(indexHtml).toContain(keyword);
    }
  });

  it('uses id="open-calendar" on exactly one element', () => {
    const matches = indexHtml.match(/id="open-calendar"/g) ?? [];
    expect(matches).toHaveLength(1);
  });
});
