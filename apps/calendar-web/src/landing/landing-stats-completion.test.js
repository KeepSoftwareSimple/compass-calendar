import { describe, expect, it } from "bun:test";

const JOURNEY_PATH = `${import.meta.dir}/journey.js`;

async function loadJourneyCommandHelpers() {
  const source = await Bun.file(JOURNEY_PATH).text();
  const known = source.slice(
    source.indexOf("const KNOWN_COMMANDS"),
    source.indexOf("/** Terminal `help` chunks"),
  );
  const oneEdit = source.slice(
    source.indexOf("function oneEditApart"),
    source.indexOf("/** Minutes after midnight"),
  );
  const runner = new Function(
    `${known}\n${oneEdit}\nreturn { KNOWN_COMMANDS, oneEditApart };`,
  );
  return runner();
}

function tabCompletions(prefix, knownCommands) {
  return knownCommands.filter((command) => command.startsWith(prefix));
}

describe("landing stats vs status commands", () => {
  it("tab-completes stat to status then stats", async () => {
    const { KNOWN_COMMANDS } = await loadJourneyCommandHelpers();
    expect(tabCompletions("stat", KNOWN_COMMANDS)).toEqual(["status", "stats"]);
    expect(tabCompletions("stats", KNOWN_COMMANDS)).toEqual(["stats"]);
    expect(tabCompletions("status", KNOWN_COMMANDS)).toEqual(["status"]);
    expect(KNOWN_COMMANDS).not.toContain("signup-count");
  });

  it("maps near-miss typos to the closer command name", async () => {
    const { KNOWN_COMMANDS, oneEditApart } = await loadJourneyCommandHelpers();
    const suggest = (command) =>
      KNOWN_COMMANDS.find((known) => oneEditApart(command, known));
    expect(suggest("staus")).toBe("status");
    expect(suggest("stts")).toBe("stats");
    expect(oneEditApart("stats", "status")).toBe(true);
    expect(suggest("stats")).toBe("status");
  });
});
