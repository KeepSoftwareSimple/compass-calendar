import { JSDOM } from "jsdom";
import { describe, expect, it } from "bun:test";

const JOURNEY_PATH = `${import.meta.dir}/journey.js`;

async function loadBuildHelpParts() {
  const source = await Bun.file(JOURNEY_PATH).text();
  const block = source.slice(
    source.indexOf("function buildHelpParts"),
    source.indexOf("function startDesktopTerminal"),
  );
  const runner = new Function(`${block}\nreturn { buildHelpParts };`);
  return runner().buildHelpParts;
}

function helpText(parts) {
  return parts
    .map((part) => (typeof part === "string" ? part : part.textContent))
    .join("");
}

describe("landing help output", () => {
  it("puts the status suffix on status, not stats", async () => {
    const buildHelpParts = await loadBuildHelpParts();
    const dom = new JSDOM("");
    const label = dom.window.document.createElement("span");
    label.className = "status-overview-label";
    label.dataset.health = "operational";
    label.textContent = "All clear";

    const text = helpText(buildHelpParts(label));

    expect(text).toContain("status       check Compass services (All clear)");
    expect(text).toContain("stats        Compass by the numbers");
    expect(text).not.toMatch(/stats[^\n]*\(All clear\)/);
  });

  it("omits the suffix when service health is unknown", async () => {
    const buildHelpParts = await loadBuildHelpParts();
    const dom = new JSDOM("");
    const label = dom.window.document.createElement("span");
    label.dataset.health = "unknown";

    const text = helpText(buildHelpParts(label));

    expect(text).toContain("status       check Compass services");
    expect(text).not.toContain("(All clear)");
  });
});
