import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function runDetector(eventName: string, files = "", ghStatus = 0) {
  const directory = mkdtempSync(join(tmpdir(), "detect-code-changes-"));
  const bin = join(directory, "bin");
  const log = join(directory, "gh.log");
  const output = join(directory, "github-output");
  mkdirSync(bin);

  writeFileSync(
    join(bin, "gh"),
    `#!/usr/bin/env bash
printf '%s\n' "$*" > "$DETECT_CODE_CHANGES_TEST_LOG"
if [ "$DETECT_CODE_CHANGES_TEST_STATUS" != "0" ]; then
  exit "$DETECT_CODE_CHANGES_TEST_STATUS"
fi
printf '%s' "$DETECT_CODE_CHANGES_TEST_FILES"
`,
    { mode: 0o755 },
  );

  const result = spawnSync(
    "bash",
    [
      ".github/scripts/detect-code-changes.sh",
      eventName,
      "example/compass",
      "42",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        DETECT_CODE_CHANGES_TEST_FILES: files,
        DETECT_CODE_CHANGES_TEST_LOG: log,
        DETECT_CODE_CHANGES_TEST_STATUS: String(ghStatus),
        GITHUB_OUTPUT: output,
        PATH: `${bin}:${process.env["PATH"]}`,
      },
    },
  );

  const details = {
    ...result,
    command: existsSync(log) ? readFileSync(log, "utf8") : "",
    output: readFileSync(output, "utf8"),
  };
  rmSync(directory, { force: true, recursive: true });
  return details;
}

const OUTPUT_KEYS = [
  "code",
  "e2e",
  "core",
  "web",
  "backend",
  "sync",
  "scripts",
  "static_web",
  "booking-web",
] as const;

const ALL_ON = [...OUTPUT_KEYS.map((key) => `${key}=true`), ""].join("\n");

const ALL_OFF = [...OUTPUT_KEYS.map((key) => `${key}=false`), ""].join("\n");

function flags(values: Partial<Record<(typeof OUTPUT_KEYS)[number], boolean>>) {
  const resolved = Object.fromEntries(
    OUTPUT_KEYS.map((key) => [key, false]),
  ) as Record<(typeof OUTPUT_KEYS)[number], boolean>;
  Object.assign(resolved, values);
  return OUTPUT_KEYS.map((key) => `${key}=${resolved[key]}`)
    .concat("")
    .join("\n");
}

describe("detect-code-changes", () => {
  it("is the single detector used by required-check workflows", () => {
    for (const workflowPath of [
      ".github/workflows/test-unit.yml",
      ".github/workflows/test-e2e.yml",
      ".github/workflows/boot-bundle.yml",
    ]) {
      const workflow = readFileSync(workflowPath, "utf8");

      expect(workflow).toContain("bash .github/scripts/detect-code-changes.sh");
      expect(workflow).not.toContain("gh api --paginate");
    }
  });

  it("gates the e2e shards on the e2e output and the unit legs on package outputs", () => {
    const e2e = readFileSync(".github/workflows/test-e2e.yml", "utf8");
    const unit = readFileSync(".github/workflows/test-unit.yml", "utf8");

    expect(e2e).toContain("e2e: ${{ steps.filter.outputs.e2e }}");
    expect(e2e).toContain("if: needs.changes.outputs.e2e == 'true'");
    expect(e2e).not.toContain("needs.changes.outputs.code");
    expect(unit).toContain("code: ${{ steps.filter.outputs.code }}");
    expect(unit).toContain("web: ${{ steps.filter.outputs.web }}");
    expect(unit).toContain(
      "booking-web: ${{ steps.filter.outputs['booking-web'] }}",
    );
    expect(unit).toContain("project: booking-web");
    expect(unit).toContain("needs.changes.outputs[matrix.project]");
    // The step loops over every `*.test.sh` rather than naming them, so the
    // contract is the loop plus the file being there to be picked up.
    expect(unit).toContain("for script_test in .github/scripts/*.test.sh");
    expect(existsSync(".github/scripts/detect-code-changes.test.sh")).toBe(
      true,
    );
    expect(unit).not.toContain("outputs.e2e");
  });

  it("runs Unit once per PR push and names Unit vs E2E", () => {
    const e2e = readFileSync(".github/workflows/test-e2e.yml", "utf8");
    const unit = readFileSync(".github/workflows/test-unit.yml", "utf8");

    expect(unit).toMatch(/^name: Unit$/m);
    expect(e2e).toMatch(/^name: E2E$/m);
    expect(unit).toContain("branches:");
    expect(unit).toContain(
      "group: unit-${{ github.event.pull_request.number || github.ref }}",
    );
    expect(unit).toContain(
      "cancel-in-progress: ${{ github.event_name == 'pull_request' }}",
    );
    expect(unit).toMatch(/^ {2}merge_group:$/m);
    expect(e2e).toMatch(/^ {2}merge_group:$/m);
    expect(unit).toContain("static:");
    expect(unit).toContain("name: unit-leg (${{ matrix.name }})");
    expect(unit).toContain("WEB_TEST_SHARD_INDEX");
    expect(unit).toContain("name: web, 1");
    expect(unit).toContain("name: web, 2");
    expect(unit).not.toContain("uses: actions/setup-node");
    expect(unit).not.toMatch(/^ {2}lint:/m);
    expect(unit).not.toMatch(/^ {2}knip:/m);
    expect(unit).not.toMatch(/^ {2}type-check:/m);
  });

  it("runs checks for non-pull-request events without calling GitHub", () => {
    for (const eventName of ["push", "merge_group"]) {
      const result = runDetector(eventName);

      expect(result.status, result.stderr).toBe(0);
      expect(result.output).toBe(ALL_ON);
      expect(result.command).toBe("");
    }
  });

  it("skips checks for docs-only pull requests", () => {
    const result = runDetector(
      "pull_request",
      ".gitignore\ndocs/testing.md\nREADME.md",
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.output).toBe(ALL_OFF);
  });

  it("skips e2e and unrelated unit legs for backend, sync, and scripts pull requests", () => {
    const result = runDetector(
      "pull_request",
      "packages/backend/src/app.ts\npackages/sync/src/jobs.ts\npackages/scripts/src/cli.ts\ndocs/sync.md",
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.output).toBe(
      flags({ code: true, backend: true, sync: true, scripts: true }),
    );
  });

  it("gates boot bundle delta on the static_web output", () => {
    const bootBundle = readFileSync(
      ".github/workflows/boot-bundle.yml",
      "utf8",
    );

    expect(bootBundle).toContain(
      "static_web: ${{ steps.filter.outputs.static_web }}",
    );
    expect(bootBundle).toContain("needs.changes.outputs.static_web == 'true'");
  });

  it("runs e2e when a backend pull request also touches anything else", () => {
    for (const other of [
      "packages/core/src/types.ts",
      "apps/calendar-web/src/app.tsx",
      "e2e/timed/event-smoke.spec.ts",
      "playwright.config.ts",
      "bun.lock",
      ".github/workflows/test-e2e.yml",
    ]) {
      const result = runDetector(
        "pull_request",
        `packages/backend/src/app.ts\n${other}`,
      );

      expect(result.status, result.stderr).toBe(0);
      expect(result.output, other).toMatch(/^code=true\ne2e=true\n/);
    }
  });

  it("runs both web unit suites when the shared calendar web app changes", () => {
    const result = runDetector(
      "pull_request",
      "docs/testing.md\napps/calendar-web/src/app.tsx",
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.output).toBe(
      flags({
        code: true,
        e2e: true,
        web: true,
        static_web: true,
        "booking-web": true,
      }),
    );
    expect(result.command).toContain(
      "api --paginate repos/example/compass/pulls/42/files --jq .[].filename",
    );
  });

  it("runs booking web unit tests on booking-only changes without running unrelated suites", () => {
    const result = runDetector(
      "pull_request",
      "apps/booking-web/src/booking/MeetCheckoutReturn.tsx",
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.output).toBe(flags({ code: true, "booking-web": true }));
  });

  it("runs booking web unit tests when its CI leg changes", () => {
    for (const file of [
      ".github/workflows/test-unit.yml",
      ".github/scripts/detect-code-changes.sh",
    ]) {
      const result = runDetector("pull_request", file);
      expect(result.status, result.stderr).toBe(0);
      expect(result.output, file).toBe(
        flags({ code: true, e2e: true, "booking-web": true }),
      );
    }
  });

  it("runs every unit leg when core, the lockfile, or a root tsconfig changes", () => {
    for (const file of [
      "packages/core/src/types.ts",
      "package.json",
      "bun.lock",
      "tsconfig.json",
      "tsconfig.typecheck.json",
    ]) {
      const result = runDetector("pull_request", file);

      expect(result.status, result.stderr).toBe(0);
      expect(result.output, file).toBe(ALL_ON);
    }
  });

  it("runs checks when the pull request file list cannot be verified", () => {
    for (const [files, ghStatus] of [
      ["", 0],
      ["", 1],
    ] as const) {
      const result = runDetector("pull_request", files, ghStatus);

      expect(result.status, result.stderr).toBe(0);
      expect(result.output).toBe(ALL_ON);
    }
  });
});
