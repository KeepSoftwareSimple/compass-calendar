import {
  BARREL_ALLOWLIST,
  duplicateEventSchemaHits,
  EM_DASH_ALLOWLIST,
  emDashHits,
  formatHit,
  htmlDocumentHits,
  inlineBootPhosphorIcons,
  isBarrelSource,
  KEYDOWN_LISTENER_ALLOWLIST,
  keydownListenerHits,
  locatorHits,
  MONGO_SERVICE_TEST_ALLOWLIST,
  matchesConstraintAllow,
  matchGlob,
  mongoServiceImportHits,
  ovenBunVersion,
  RULE_HELP,
  scanBunDockerfilePins,
  scanConstraints,
  scanRuntimeStageCopies,
  signupStepViewedDirectTrackHits,
  stripUnusedPhosphorWeights,
  WEB_LOCATOR_ALLOWLIST,
  ZOD_V3_ALLOWLIST,
  zodV3ImportHits,
} from "./check-agent-constraints";
import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("isBarrelSource", () => {
  it("treats export-from index modules as barrels", () => {
    expect(isBarrelSource('export { Foo } from "./Foo";\n')).toBe(true);
    expect(isBarrelSource('export * from "./widgets";\n')).toBe(true);
  });

  it("treats import-then-named-export as a barrel", () => {
    expect(
      isBarrelSource('import { Foo } from "./Foo";\nexport { Foo };\n'),
    ).toBe(true);
  });

  it("does not treat the web app entry as a barrel", () => {
    expect(
      isBarrelSource(`
import { initPosthog } from "@web/auth/posthog/posthog.bootstrap";
initPosthog();
void import("./app.bootstrap");
`),
    ).toBe(false);
  });

  it("does not treat router config that defines its own exports as a barrel", () => {
    expect(
      isBarrelSource(`
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "@web/routers/router.routes";
export const router = createRouter({ routeTree });
`),
    ).toBe(false);
  });
});

describe("locatorHits", () => {
  it("flags RTL getByTestId and querySelector", () => {
    expect(locatorHits('screen.getByTestId("x");\n')).toEqual([1]);
    expect(locatorHits('container.querySelector(".foo");\n')).toEqual([1]);
  });

  it("does not flag production data-* attributes", () => {
    expect(locatorHits('<div data-state="open" />\n')).toEqual([]);
  });
});

describe("mongoServiceImportHits", () => {
  it("flags backend mongoService imports", () => {
    expect(
      mongoServiceImportHits(
        'import mongoService from "@backend/common/services/mongo.service";\n',
      ),
    ).toEqual([1]);
  });

  it("does not flag sync-mongo.service", () => {
    expect(
      mongoServiceImportHits(
        'import { type SyncMongoService } from "@sync/storage/sync-mongo.service";\n',
      ),
    ).toEqual([]);
  });
});

describe("duplicateEventSchemaHits", () => {
  it("flags a local EventSchema zod object", () => {
    expect(
      duplicateEventSchemaHits(
        "const EventSchema = z.object({\n  title: z.string(),\n});\n",
      ),
    ).toEqual([1]);
  });

  it("does not flag CompassEventSchema from core", () => {
    expect(
      duplicateEventSchemaHits(
        'import { CompassEventSchema } from "@compass/core/types/compass-event.contracts";\n',
      ),
    ).toEqual([]);
  });
});

describe("htmlDocumentHits", () => {
  it("flags hand-rolled html documents", () => {
    const source = [
      "const html = `<!DOCTYPE html>",
      '<html lang="en">',
      "<p>hi</p>`;",
      "const htmlBody = renderPlainEmail(content).html;",
    ].join("\n");
    expect(htmlDocumentHits(source)).toEqual([2]);
  });
});

describe("emDashHits", () => {
  it("flags em-dashes in strings and JSX text but not comments", () => {
    const source = [
      "// a comment \u2014 with a dash",
      "/* block \u2014 comment */ const ok = 1;",
      'const label = "Save \u2014 later";',
      "  {/* jsx \u2014 comment */}",
      "<p>Ready \u2014 go</p>",
      'const url = "https://x.test/a\u2014b";',
    ].join("\n");
    expect(emDashHits(source)).toEqual([3, 5, 6]);
  });
});

describe("zodV3ImportHits", () => {
  it("flags the bare zod path and zod/v3, not zod/v4 or zod/v4-mini", () => {
    expect(zodV3ImportHits('import { z } from "zod";\n')).toEqual([1]);
    expect(zodV3ImportHits('import { z } from "zod/v3";\n')).toEqual([1]);
    expect(zodV3ImportHits('import { z } from "zod/v4";\n')).toEqual([]);
    expect(zodV3ImportHits('import { z } from "zod/v4-mini";\n')).toEqual([]);
  });
});

describe("keydownListenerHits", () => {
  it("flags raw keydown listeners", () => {
    expect(
      keydownListenerHits('document.addEventListener("keydown", onKey);\n'),
    ).toEqual([1]);
    expect(
      keydownListenerHits('window.addEventListener("resize", onResize);\n'),
    ).toEqual([]);
  });
});

describe("signupStepViewedDirectTrackHits", () => {
  it("flags bare track calls for signup_step_viewed", () => {
    expect(
      signupStepViewedDirectTrackHits(
        'track("signup_step_viewed", { step_name: "welcome_viewed" });\n',
      ),
    ).toEqual([1]);
    expect(
      signupStepViewedDirectTrackHits('trackSignupStep("welcome_viewed");\n'),
    ).toEqual([]);
  });
});

describe("formatHit", () => {
  it("prints the path, rule, detail, and how to fix it", () => {
    const text = formatHit({
      path: "self-host/Dockerfile.backend",
      rule: "bun-pin",
      line: 1,
      detail: "oven/bun:1.2.18 but CI pins 1.3.14",
    });
    expect(text).toContain("self-host/Dockerfile.backend:1 bun-pin");
    expect(text).toContain("oven/bun:1.2.18 but CI pins 1.3.14");
    expect(text).toContain(RULE_HELP["bun-pin"]!);
  });

  it("documents every rule the scanner can emit", () => {
    for (const rule of [
      "barrel",
      "web-locator",
      "mongoService-import",
      "duplicate-event-schema",
      "bun-pin",
      "zod-import",
      "em-dash",
      "keydown-listener",
      "signup-step-viewed-track",
    ]) {
      expect(RULE_HELP[rule]?.length ?? 0).toBeGreaterThan(20);
    }
  });
});

describe("scanConstraints", () => {
  it("fails a v3 zod import, an em-dash string, and a raw keydown listener", () => {
    const root = mkdtempSync(join(tmpdir(), "agent-constraints-new-"));
    writeTree(root, {
      "apps/calendar-web/src/index.tsx":
        'import { init } from "@web/auth/posthog/posthog.bootstrap";\nvoid import("./app.bootstrap");\n',
      "packages/core/src/types/new.contracts.ts": 'import { z } from "zod";\n',
      "apps/calendar-web/src/toast.ts":
        '// fine \u2014 in a comment\nexport const msg = "Saved \u2014 finally";\n',
      "apps/calendar-web/src/toast.test.ts":
        'expect("a \u2014 b").toBe("a \u2014 b");\n',
      "apps/calendar-web/src/Widget.tsx":
        'document.addEventListener("keydown", () => {});\n',
      "apps/calendar-web/src/shortcuts/engine.ts":
        'document.addEventListener("keydown", () => {});\n',
    });

    const hits = scanConstraints(root).map(
      (hit) => `${hit.rule}:${hit.path}:${hit.line}`,
    );
    expect(hits).toContain(
      "zod-import:packages/core/src/types/new.contracts.ts:1",
    );
    expect(hits).toContain("em-dash:apps/calendar-web/src/toast.ts:2");
    expect(hits).toContain(
      "keydown-listener:apps/calendar-web/src/Widget.tsx:1",
    );
    expect(hits.some((hit) => hit.includes("toast.test.ts"))).toBe(false);
    expect(hits.some((hit) => hit.includes("shortcuts/engine.ts"))).toBe(false);
  });

  it("fails a new barrel, locator, mongoService import, and duplicate schema", () => {
    const root = mkdtempSync(join(tmpdir(), "agent-constraints-"));
    writeTree(root, {
      "apps/calendar-web/src/foo/index.ts": 'export { Foo } from "./Foo";\n',
      "apps/calendar-web/src/index.tsx":
        'import { init } from "@web/auth/posthog/posthog.bootstrap";\nvoid import("./app.bootstrap");\n',
      "apps/calendar-web/src/Widget.test.tsx": 'screen.getByTestId("x");\n',
      "apps/calendar-web/src/Widget.tsx": '<div data-state="open" />\n',
      "packages/backend/src/new.service.test.ts":
        'import mongoService from "@backend/common/services/mongo.service";\n',
      "apps/calendar-web/src/dup.ts":
        "const EventSchema = z.object({ title: z.string() });\n",
      "apps/calendar-web/src/icons.ts":
        'import { XIcon } from "@phosphor-icons/react";\nimport { CheckIcon } from "@phosphor-icons/react/dist/csr/Check";\n',
    });

    const hits = scanConstraints(root).map((hit) => `${hit.rule}:${hit.path}`);
    expect(hits).toContain("barrel:apps/calendar-web/src/foo/index.ts");
    expect(hits).toContain("web-locator:apps/calendar-web/src/Widget.test.tsx");
    expect(hits).toContain(
      "mongoService-import:packages/backend/src/new.service.test.ts",
    );
    expect(hits).toContain(
      "duplicate-event-schema:apps/calendar-web/src/dup.ts",
    );
    expect(hits).toContain("phosphor-barrel:apps/calendar-web/src/icons.ts");
    expect(
      hits.some((hit) => hit.includes("apps/calendar-web/src/index.tsx")),
    ).toBe(false);
    expect(
      hits.some((hit) => hit.includes("apps/calendar-web/src/Widget.tsx")),
    ).toBe(false);
  });

  it("rejects a phosphor barrel import and allows a deep icon path", () => {
    const root = mkdtempSync(join(tmpdir(), "phosphor-barrel-"));
    writeTree(root, {
      "apps/calendar-web/src/icons.ts":
        'import { XIcon } from "@phosphor-icons/react";\nimport { CheckIcon } from "@phosphor-icons/react/dist/csr/Check";\n',
    });

    const lines = scanConstraints(root)
      .filter((hit) => hit.rule === "phosphor-barrel")
      .map((hit) => hit.line);
    expect(lines).toEqual([1]);
  });

  it("ignores a phosphor barrel import in a test file", () => {
    const root = mkdtempSync(join(tmpdir(), "phosphor-barrel-test-"));
    writeTree(root, {
      "apps/calendar-web/src/icons.test.ts":
        'import { PlusIcon } from "@phosphor-icons/react";\n',
    });

    const hits = scanConstraints(root).filter(
      (hit) => hit.rule === "phosphor-barrel",
    );
    expect(hits).toEqual([]);
  });

  it("drops unused phosphor weights and keeps regular, bold, and fill", () => {
    const source = `const e = /* @__PURE__ */ new Map([
  [
    "bold",
    /* @__PURE__ */ a.createElement("path", { d: "bold" })
  ],
  [
    "duotone",
    /* @__PURE__ */ a.createElement("path", { d: "duotone" })
  ],
  [
    "fill",
    /* @__PURE__ */ a.createElement("path", { d: "fill" })
  ],
  [
    "light",
    /* @__PURE__ */ a.createElement("path", { d: "light" })
  ],
  [
    "regular",
    /* @__PURE__ */ a.createElement("path", { d: "regular" })
  ],
  [
    "thin",
    /* @__PURE__ */ a.createElement("path", { d: "thin" })
  ]
]);
`;
    const stripped = stripUnusedPhosphorWeights(source);
    expect(stripped).toContain('"bold"');
    expect(stripped).toContain('"fill"');
    expect(stripped).toContain('"regular"');
    expect(stripped).not.toContain('"thin"');
    expect(stripped).not.toContain('"light"');
    expect(stripped).not.toContain('"duotone"');
  });

  it("inlines boot-path X and Check imports and leaves other files alone", () => {
    const source =
      'import { XIcon } from "@phosphor-icons/react/dist/csr/X";\nexport const View = () => <XIcon size={16} />;\n';
    const inlined = inlineBootPhosphorIcons(
      "/repo/apps/calendar-web/src/components/PointerHint/DiscardUnsavedChangesDialog.tsx",
      source,
    );
    expect(inlined).not.toContain("@phosphor-icons/react");
    expect(inlined).toContain("function XIcon");
    expect(inlined).toContain("<XIcon size={16} />");

    const check =
      'import { CheckIcon } from "@phosphor-icons/react/dist/csr/Check";\n<CheckIcon weight="bold" />;\n';
    const checkInlined = inlineBootPhosphorIcons(
      "/repo/ConnectCalendarPrompt.tsx",
      check,
    );
    expect(checkInlined).not.toContain("@phosphor-icons/react");
    expect(checkInlined).toContain('weight === "bold"');

    expect(
      inlineBootPhosphorIcons("/repo/SidebarCloseButton.tsx", source),
    ).toBe(source);
  });

  it("does not require checker edits for new provider test files", () => {
    const root = mkdtempSync(join(tmpdir(), "provider-tests-"));
    writeTree(root, {
      "apps/calendar-web/src/index.tsx":
        'import { init } from "@web/auth/posthog/posthog.bootstrap";\nvoid import("./app.bootstrap");\n',
      "packages/sync/src/providers/microsoft/x.test.ts":
        'describe("x", () => {\n  it("ok", () => {\n    expect(true).toBe(true);\n  });\n});\n',
      "apps/calendar-web/src/auth/providers/y.test.tsx":
        'it("renders a named control", () => {\n  expect("Save").toBe("Save");\n});\n',
    });

    const hits = scanConstraints(root);
    expect(
      hits.filter(
        (hit) =>
          hit.path.includes("providers/microsoft") ||
          hit.path.includes("auth/providers"),
      ),
    ).toEqual([]);
  });

  it("still flags locators in new web tests outside documented globs", () => {
    const root = mkdtempSync(join(tmpdir(), "locator-new-"));
    writeTree(root, {
      "apps/calendar-web/src/index.tsx":
        'import { init } from "@web/auth/posthog/posthog.bootstrap";\nvoid import("./app.bootstrap");\n',
      "apps/calendar-web/src/auth/providers/y.test.tsx":
        'screen.getByTestId("provider-row");\n',
    });

    expect(
      scanConstraints(root).map((hit) => `${hit.rule}:${hit.path}`),
    ).toContain("web-locator:apps/calendar-web/src/auth/providers/y.test.tsx");
  });
});

describe("constraint allowlist globs", () => {
  it("matches nested shortcut tests and not auth provider tests", () => {
    expect(
      matchGlob(
        "apps/calendar-web/src/shortcuts/edit-sequence/EditSequenceMenu.test.tsx",
        "apps/calendar-web/src/shortcuts/**/*.test.tsx",
      ),
    ).toBe(true);
    expect(
      matchesConstraintAllow(
        "apps/calendar-web/src/auth/providers/y.test.tsx",
        WEB_LOCATOR_ALLOWLIST,
      ),
    ).toBe(false);
    expect(
      matchesConstraintAllow(
        "apps/calendar-web/src/views/Forms/EventForm/EventForm.readOnly.test.tsx",
        WEB_LOCATOR_ALLOWLIST,
      ),
    ).toBe(true);
    expect(
      matchesConstraintAllow(
        "apps/calendar-web/src/views/Forms/EventForm/DateControlsSection/RecurrenceSection/RecurrenceSection.test.tsx",
        WEB_LOCATOR_ALLOWLIST,
      ),
    ).toBe(true);
  });

  it("covers backend db tests and the mongoService unit test", () => {
    expect(
      matchesConstraintAllow(
        "packages/backend/src/billing/billing.guard.db.test.ts",
        MONGO_SERVICE_TEST_ALLOWLIST,
      ),
    ).toBe(true);
    expect(
      matchesConstraintAllow(
        "packages/backend/src/common/services/mongo.service.test.ts",
        MONGO_SERVICE_TEST_ALLOWLIST,
      ),
    ).toBe(true);
    expect(
      matchesConstraintAllow(
        "packages/backend/src/new.service.test.ts",
        MONGO_SERVICE_TEST_ALLOWLIST,
      ),
    ).toBe(false);
  });

  it("keeps allowlists empty or glob entries with a reason", () => {
    expect(BARREL_ALLOWLIST).toEqual([]);
    for (const entry of [
      ...WEB_LOCATOR_ALLOWLIST,
      ...MONGO_SERVICE_TEST_ALLOWLIST,
      ...ZOD_V3_ALLOWLIST,
      ...EM_DASH_ALLOWLIST,
      ...KEYDOWN_LISTENER_ALLOWLIST,
    ]) {
      expect(entry.glob.length).toBeGreaterThan(0);
      expect(entry.reason.length).toBeGreaterThan(0);
    }
  });
});

describe("scanBunDockerfilePins", () => {
  it("strips the slim suffix when comparing oven/bun tags", () => {
    expect(ovenBunVersion("1.3.14")).toBe("1.3.14");
    expect(ovenBunVersion("1.3.14-slim")).toBe("1.3.14");
  });

  it("accepts the repo Dockerfiles against test-unit.yml", () => {
    expect(scanBunDockerfilePins()).toEqual([]);
  });

  it("fails when the e2e npm bun@ install differs from CI", () => {
    const root = mkdtempSync(join(tmpdir(), "bun-pin-"));
    writeTree(root, {
      ".github/workflows/test-unit.yml": "bun-version: 1.3.14\n",
      ".github/workflows/test-e2e.yml":
        "run: |\n  npm install --global --no-audit --no-fund bun@1.2.18\n",
    });

    const hits = scanBunDockerfilePins(root);
    expect(hits.map((hit) => `${hit.rule}:${hit.path}:${hit.detail}`)).toEqual([
      "bun-pin:.github/workflows/test-e2e.yml:bun@1.2.18 but CI pins 1.3.14",
    ]);
  });

  it("fails when the e2e workflow has no npm bun@ install", () => {
    const root = mkdtempSync(join(tmpdir(), "bun-pin-"));
    writeTree(root, {
      ".github/workflows/test-unit.yml": "bun-version: 1.3.14\n",
      ".github/workflows/test-e2e.yml": "uses: oven-sh/setup-bun@v2\n",
    });

    expect(scanBunDockerfilePins(root).map((hit) => hit.path)).toEqual([
      ".github/workflows/test-e2e.yml",
    ]);
  });

  it("fails when one Dockerfile oven/bun tag differs from CI", () => {
    const root = mkdtempSync(join(tmpdir(), "bun-pin-"));
    writeTree(root, {
      ".github/workflows/test-unit.yml": "bun-version: 1.3.14\n",
      "self-host/Dockerfile.backend": "FROM oven/bun:1.2.18 AS build\n",
      ".github/docker/Dockerfile.web":
        "FROM oven/bun:1.3.14 AS build\nFROM oven/bun:1.3.14-slim AS runtime\n",
    });

    const hits = scanBunDockerfilePins(root);
    expect(hits.map((hit) => `${hit.rule}:${hit.path}`)).toEqual([
      "bun-pin:self-host/Dockerfile.backend",
    ]);
  });
});

describe("scanRuntimeStageCopies", () => {
  const SERVER = 'import { A } from "../apps/calendar-web/a";\n';
  const COPY =
    "COPY --from=build /app/apps/calendar-web/a.ts ./apps/calendar-web/a.ts\n" +
    "COPY --from=build /app/self-host/serve-web.ts ./self-host/serve-web.ts\n";

  function webTree(runtimeBody: string): Record<string, string> {
    const dockerfile = `FROM oven/bun:1.3.14 AS build\nFROM oven/bun:1.3.14-slim AS runtime\n${runtimeBody}`;
    return {
      "apps/calendar-web/a.ts": "export const A = 1;\n",
      "self-host/serve-web.ts": SERVER,
      "self-host/Dockerfile.web": dockerfile,
      ".github/docker/Dockerfile.web": dockerfile,
    };
  }

  it("passes when both runtime stages copy the imported file", () => {
    const root = mkdtempSync(join(tmpdir(), "runtime-copy-"));
    writeTree(root, webTree(COPY));

    expect(scanRuntimeStageCopies(root)).toEqual([]);
  });

  it("flags both Dockerfiles when the import is never copied", () => {
    const root = mkdtempSync(join(tmpdir(), "runtime-copy-"));
    writeTree(
      root,
      webTree(
        "COPY --from=build /app/self-host/serve-web.ts ./self-host/serve-web.ts\n",
      ),
    );

    expect(scanRuntimeStageCopies(root).map((hit) => hit.path)).toEqual([
      "self-host/Dockerfile.web",
      ".github/docker/Dockerfile.web",
    ]);
  });

  it("ignores a copy that only the build stage makes", () => {
    const root = mkdtempSync(join(tmpdir(), "runtime-copy-"));
    const files = webTree(
      "COPY --from=build /app/self-host/serve-web.ts ./self-host/serve-web.ts\n",
    );
    const early =
      "FROM oven/bun:1.3.14 AS build\n" +
      "COPY --from=x /app/apps/calendar-web/a.ts ./apps/calendar-web/a.ts\n" +
      "FROM oven/bun:1.3.14-slim AS runtime\n" +
      "COPY --from=build /app/self-host/serve-web.ts ./self-host/serve-web.ts\n";
    files["self-host/Dockerfile.web"] = early;
    files[".github/docker/Dockerfile.web"] = early;
    writeTree(root, files);

    expect(scanRuntimeStageCopies(root)).toHaveLength(2);
  });
});

function writeTree(root: string, files: Record<string, string>): void {
  for (const [rel, source] of Object.entries(files)) {
    const path = join(root, rel);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, source);
  }
}
