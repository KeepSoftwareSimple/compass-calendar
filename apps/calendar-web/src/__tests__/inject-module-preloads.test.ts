import {
  ALWAYS_BOOT_SOURCES,
  collectBootOutputKeys,
  injectModulePreloads,
} from "../../inject-module-preloads";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const HTML = `<!doctype html>
<html>
  <head>
    <link rel="stylesheet" href="/index.css" />
  </head>
  <body></body>
</html>
`;

const staticImport = (p: string) => ({ path: p, kind: "import-statement" });
const dynamicImport = (p: string) => ({ path: p, kind: "dynamic-import" });

describe("injectModulePreloads", () => {
  let outdir: string;

  beforeEach(() => {
    outdir = mkdtempSync(path.join(tmpdir(), "inject-preloads-"));
  });

  afterEach(() => {
    rmSync(outdir, { recursive: true, force: true });
  });

  const writeHtml = (content: string) =>
    Bun.write(path.join(outdir, "index.html"), content);

  const readHtml = () => Bun.file(path.join(outdir, "index.html")).text();

  it("preloads the static closure plus the entry's boot dynamic import, excluding lazy chunks", async () => {
    await writeHtml(HTML);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [
            staticImport("./chunk-static.js"),
            dynamicImport("./chunk-boot.js"),
          ],
        },
        "./chunk-static.js": { imports: [staticImport("./chunk-deep.js")] },
        "./chunk-deep.js": { imports: [] },
        "./chunk-boot.js": {
          imports: [
            staticImport("./chunk-shared.js"),
            dynamicImport("./chunk-lazy.js"),
          ],
        },
        "./chunk-shared.js": { imports: [] },
        "./chunk-lazy.js": { imports: [] },
      },
    };

    const critical = await injectModulePreloads(outdir, metafile, []);

    expect(critical).toEqual([
      "chunk-static.js",
      "chunk-boot.js",
      "chunk-deep.js",
      "chunk-shared.js",
    ]);
    expect(await readHtml()).toBe(`<!doctype html>
<html>
  <head>
    <link rel="stylesheet" href="/index.css" />
    <link rel="modulepreload" href="/chunk-static.js" />
  <link rel="modulepreload" href="/chunk-boot.js" />
  <link rel="modulepreload" href="/chunk-deep.js" />
  <link rel="modulepreload" href="/chunk-shared.js" />
</head>
  <body></body>
</html>
`);
  });

  it("prefixes preload hrefs with the bundle's public path", async () => {
    await writeHtml(HTML);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [
            staticImport("./chunk-a.js"),
            dynamicImport("./chunk-b.js"),
          ],
        },
        "./chunk-a.js": { imports: [] },
        "./chunk-b.js": { imports: [] },
      },
    };

    await injectModulePreloads(outdir, metafile, [], "/meet/");

    const html = await readHtml();
    expect(html).toContain(
      '<link rel="modulepreload" href="/meet/chunk-a.js" />',
    );
    expect(html).toContain(
      '<link rel="modulepreload" href="/meet/chunk-b.js" />',
    );
    expect(html).not.toContain('href="/chunk-');
  });

  it("preloads the selected route in a separate HTML shell without its conditional guest prefetch", async () => {
    await writeHtml(HTML);
    const landingPath = path.join(outdir, "meet-landing.html");
    await Bun.write(landingPath, HTML);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [
            staticImport("./chunk-static.js"),
            dynamicImport("./chunk-bootstrap.js"),
            dynamicImport("./chunk-guest-prefetch.js"),
          ],
        },
        "./chunk-static.js": { imports: [] },
        "./chunk-bootstrap.js": {
          imports: [
            dynamicImport("./chunk-root.js"),
            dynamicImport("./chunk-landing.js"),
            dynamicImport("./chunk-guest.js"),
          ],
          inputs: { "src/app.bootstrap.tsx": {} },
        },
        "./chunk-guest-prefetch.js": {
          imports: [],
          inputs: { "src/booking/public-booking-route-prefetch.ts": {} },
        },
        "./chunk-root.js": {
          imports: [],
          inputs: { "src/components/BookingRoot.tsx": {} },
        },
        "./chunk-landing.js": {
          imports: [staticImport("./chunk-landing-shared.js")],
          inputs: { "src/landing/MeetLandingPage.tsx": {} },
        },
        "./chunk-landing-shared.js": { imports: [] },
        "./chunk-guest.js": { imports: [] },
      },
    };

    const chunks = await injectModulePreloads(
      outdir,
      metafile,
      ["src/components/BookingRoot.tsx", "src/landing/MeetLandingPage.tsx"],
      "/meet/",
      "meet-landing.html",
      ["src/app.bootstrap.tsx"],
    );

    expect(chunks).toEqual([
      "chunk-static.js",
      "chunk-bootstrap.js",
      "chunk-root.js",
      "chunk-landing.js",
      "chunk-landing-shared.js",
    ]);
    const landingHtml = await Bun.file(landingPath).text();
    expect(landingHtml).toContain('href="/meet/chunk-landing.js"');
    expect(landingHtml).not.toContain("chunk-guest");
    expect(await readHtml()).toBe(HTML);
    expect(collectBootOutputKeys(metafile, [])).toContain(
      "./chunk-guest-prefetch.js",
    );
  });

  it("visits shared chunks once and accepts a JSON-string metafile", async () => {
    await writeHtml(HTML);
    const metafile = JSON.stringify({
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-a.js"), staticImport("./chunk-b.js")],
        },
        "./chunk-a.js": { imports: [staticImport("./chunk-shared.js")] },
        "./chunk-b.js": { imports: [staticImport("./chunk-shared.js")] },
        "./chunk-shared.js": { imports: [] },
      },
    });

    const critical = await injectModulePreloads(outdir, metafile, []);

    expect(critical).toEqual(["chunk-a.js", "chunk-b.js", "chunk-shared.js"]);
  });

  it("preloads the chunk holding an always-boot source plus its static closure", async () => {
    await writeHtml(HTML);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-boot.js")],
        },
        "./chunk-boot.js": {
          imports: [dynamicImport("./chunk-rootshell.js")],
        },
        "./chunk-rootshell.js": {
          // Input keys are cwd-relative in real builds; matched by suffix.
          inputs: {
            "apps/calendar-web/src/components/RootShell/RootShell.tsx": {},
          },
          imports: [
            staticImport("./chunk-auth.js"),
            dynamicImport("./chunk-lazy.js"),
          ],
        },
        "./chunk-auth.js": { imports: [] },
        "./chunk-lazy.js": { imports: [] },
      },
    };

    const critical = await injectModulePreloads(outdir, metafile, [
      "apps/calendar-web/src/components/RootShell/RootShell.tsx",
    ]);

    // The entry's own graph first, the always-boot closure after it.
    expect(critical).toEqual([
      "chunk-boot.js",
      "chunk-rootshell.js",
      "chunk-auth.js",
    ]);
  });

  it("orders the entry graph before always-boot closures and skips other lazy views", () => {
    // The default set is the two shell chunks only: route chunks measured
    // slower when preloaded (see ALWAYS_BOOT_SOURCES). This walk uses an
    // explicit list to pin the order and the exclusion of lazy siblings.
    expect(ALWAYS_BOOT_SOURCES).toEqual([
      "src/components/RootShell/AppRoot.tsx",
      "src/components/RootShell/RootShell.tsx",
    ]);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-boot.js")],
        },
        "./chunk-boot.js": {
          imports: [
            dynamicImport("./chunk-approot.js"),
            dynamicImport("./chunk-rootshell.js"),
            dynamicImport("./chunk-root.js"),
            dynamicImport("./chunk-week.js"),
            dynamicImport("./chunk-life.js"),
          ],
        },
        "./chunk-approot.js": {
          inputs: {
            "apps/calendar-web/src/components/RootShell/AppRoot.tsx": {},
          },
          imports: [],
        },
        "./chunk-rootshell.js": {
          inputs: {
            "apps/calendar-web/src/components/RootShell/RootShell.tsx": {},
          },
          imports: [],
        },
        "./chunk-root.js": {
          inputs: { "apps/calendar-web/src/views/Root.tsx": {} },
          imports: [staticImport("./chunk-root-only.js")],
        },
        "./chunk-root-only.js": { imports: [] },
        "./chunk-week.js": {
          inputs: { "apps/calendar-web/src/views/Week/WeekView.tsx": {} },
          imports: [
            staticImport("./chunk-week-only.js"),
            dynamicImport("./chunk-monthpicker.js"),
          ],
        },
        "./chunk-week-only.js": { imports: [] },
        "./chunk-monthpicker.js": { imports: [] },
        "./chunk-life.js": {
          inputs: { "apps/calendar-web/src/views/Life/LifeView.tsx": {} },
          imports: [],
        },
      },
    };

    const keys = collectBootOutputKeys(metafile, [
      ...ALWAYS_BOOT_SOURCES,
      "src/views/Root.tsx",
      "src/views/Week/WeekView.tsx",
    ]);

    expect(keys).toEqual([
      "./index.js",
      "./chunk-boot.js",
      "./chunk-approot.js",
      "./chunk-rootshell.js",
      "./chunk-root.js",
      "./chunk-root-only.js",
      "./chunk-week.js",
      "./chunk-week-only.js",
    ]);
    expect(keys).not.toContain("./chunk-life.js");
    expect(keys).not.toContain("./chunk-monthpicker.js");
  });

  it("fails loudly when an always-boot source is in no output", async () => {
    await writeHtml(HTML);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-a.js")],
        },
        "./chunk-a.js": { imports: [] },
      },
    };

    expect(
      injectModulePreloads(outdir, metafile, [
        "apps/calendar-web/src/Gone.tsx",
      ]),
    ).rejects.toThrow("Always-boot source");
  });

  it("injects inside head even when a comment contains the closing tag text", async () => {
    await writeHtml(`<!doctype html>
<html>
  <head>
    <!-- links are injected before </head> -->
  </head>
  <body></body>
</html>
`);
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-a.js")],
        },
        "./chunk-a.js": { imports: [] },
      },
    };

    await injectModulePreloads(outdir, metafile, []);

    expect(await readHtml()).toBe(`<!doctype html>
<html>
  <head>
    <!-- links are injected before </head> -->
    <link rel="modulepreload" href="/chunk-a.js" />
</head>
  <body></body>
</html>
`);
  });

  it("fails loudly when the build passes no metafile", async () => {
    await writeHtml(HTML);

    expect(injectModulePreloads(outdir, undefined)).rejects.toThrow("metafile");
  });

  it("fails loudly when the walk finds no chunks", async () => {
    await writeHtml(HTML);
    const metafile = {
      outputs: {
        "./index.js": { entryPoint: "src/index.tsx", imports: [] },
      },
    };

    expect(injectModulePreloads(outdir, metafile, [])).rejects.toThrow(
      "No boot-critical chunks found",
    );
  });

  it("fails loudly when index.html has no head", async () => {
    await writeHtml("<html><body></body></html>");
    const metafile = {
      outputs: {
        "./index.js": {
          entryPoint: "src/index.tsx",
          imports: [staticImport("./chunk-a.js")],
        },
        "./chunk-a.js": { imports: [] },
      },
    };

    expect(injectModulePreloads(outdir, metafile, [])).rejects.toThrow(
      "no <head>",
    );
  });
});
