const JOURNEY_PATH = `${import.meta.dir}/journey.js`;

const FORMAT_START = "// Landing public stats copy anchor";
const FORMAT_END = "function startDesktopTerminal";

/** Format helpers inlined in journey.js for the landing terminal stats command. */
export async function loadPublicStatsFormatFromJourney() {
  const source = await Bun.file(JOURNEY_PATH).text();
  const start = source.indexOf(FORMAT_START);
  const end = source.indexOf(FORMAT_END);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("Could not find public stats format block in journey.js");
  }
  const block = source.slice(start, end);
  const runner = new Function(
    `${block}\nreturn { daysSinceFirstCode, formatFirstCodeDaysLine, formatPublicStatsOutput };`,
  );
  return runner() as {
    daysSinceFirstCode: (
      now?: Date,
      anchor?: { year: number; month: number; day: number },
    ) => number;
    formatFirstCodeDaysLine: (
      days?: number,
      anchor?: { year: number; month: number; day: number },
    ) => string;
    formatPublicStatsOutput: (
      stats: { signups: number; events: number } | null | undefined,
      now?: Date,
    ) => string;
  };
}
