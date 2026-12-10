import { DEMO_DATA_SEED_FLAG_KEY } from "@web/common/storage/migrations/external/demo-data-seed";
import { EXTERNAL_MIGRATION_COMPLETED_FLAG } from "@web/common/storage/migrations/migrations";
import { describe, expect, it } from "bun:test";
import { join } from "node:path";

/**
 * Playwright specs run in the browser and cannot import `@web/*` (the e2e
 * tsconfig maps `@core/*` only), so the harnesses that pre-mark the demo-data
 * seed write its localStorage key and the runner's sentinel as literals. These
 * assertions are the seam instead: they read those literals back out and
 * compare them to the owning constants.
 *
 * Without this, a harness could disagree with the runner silently.
 * `demo-week-fixture.util.ts` did: it wrote "done", which
 * `runExternalMigrations` does not accept, so the first-run sample seed still
 * ran and raced the fixture's own `replaceAll`, and leaked sample events into
 * the demo-week screenshots.
 */
const HARNESSES = [
  "e2e/utils/demo-week-fixture.util.ts",
  "e2e/utils/event-test-utils.ts",
] as const;

async function readHarness(relativePath: string): Promise<string> {
  const file = Bun.file(join(process.cwd(), relativePath));
  if (!(await file.exists())) {
    throw new Error(
      `${relativePath} no longer exists. Point this test at the harness that pre-marks the demo-data seed, or delete it with the harness.`,
    );
  }
  return file.text();
}

describe("e2e demo-data-seed flag literals", () => {
  for (const relativePath of HARNESSES) {
    describe(relativePath, () => {
      it("spells the flag key the way the migration owns it", async () => {
        const source = await readHarness(relativePath);

        expect(source).toInclude(DEMO_DATA_SEED_FLAG_KEY);
      });

      it("pairs that key only with the sentinel the runner accepts", async () => {
        const source = await readHarness(relativePath);
        const paired = [
          ...source.matchAll(
            new RegExp(
              `${DEMO_DATA_SEED_FLAG_KEY.replaceAll(".", "\\.")}"[\\s)]*(?::|===)\\s*"(?<value>[^"]*)"`,
              "gu",
            ),
          ),
        ].map((match) => match.groups?.value);

        expect(paired.length).toBeGreaterThan(0);
        for (const value of paired) {
          expect(value).toBe(EXTERNAL_MIGRATION_COMPLETED_FLAG);
        }
      });
    });
  }
});
