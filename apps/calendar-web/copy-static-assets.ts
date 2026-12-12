import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";
import { injectServiceStatusDisclosure } from "@web/landing/service-status.markup";
import {
  BUJO_LANDING_ASSET_DIR,
  BUJO_LANDING_HTML,
  LANDING_ASSET_DIR,
  LANDING_HTML,
} from "./landing-static-path";
import path from "node:path";

// index.html references the bundle's outputs by fixed names: Bun names a JS
// entrypoint's outputs after the entry file (src/index.tsx -> /index.js +
// /index.css), so the HTML needs no tag rewriting and is copied verbatim like
// the other static assets. The assert fails the build loudly if that naming
// contract ever changes (e.g. the entry file is renamed or hashing is added).
export async function copyStaticAssets(
  outdir: string,
  apiBaseUrl: string,
  analyticsDefine?: Record<string, string>,
) {
  for (const bundleOutput of ["index.js", "index.css"]) {
    if (!(await Bun.file(path.join(outdir, bundleOutput)).exists())) {
      throw new Error(
        `Bundle output ${bundleOutput} missing from ${outdir}, but index.html references it by name`,
      );
    }
  }

  await Bun.write(
    path.join(outdir, "index.html"),
    Bun.file(path.resolve(import.meta.dir, "src/index.html")),
  );

  // Copied unhashed (not via Bun's asset pipeline) so index.html's favicon
  // link and meta tags like og:image reference stable URLs across builds.
  await Bun.write(
    path.join(outdir, "favicon.ico"),
    Bun.file(path.resolve(import.meta.dir, "src/favicon.ico")),
  );
  await Bun.write(
    path.join(outdir, "og-image.png"),
    Bun.file(path.resolve(import.meta.dir, "src/assets/png/og-image.png")),
  );
  await Bun.write(
    path.join(outdir, "sitemap.xml"),
    Bun.file(path.resolve(import.meta.dir, "src/sitemap.xml")),
  );
  await Bun.write(
    path.join(outdir, "robots.txt"),
    Bun.file(path.resolve(import.meta.dir, "src/robots.txt")),
  );

  // The homepage is served independently of the calendar bundle.
  const landingDir = path.resolve(import.meta.dir, "src/landing");
  let landingHtml = await Bun.file(path.join(landingDir, "index.html")).text();
  landingHtml = landingHtml
    .replace(
      "<!-- landing-pirate -->",
      renderToStaticMarkup(createElement(PixelPirate)),
    )
    .replace(
      "<!-- footer-pirate -->",
      renderToStaticMarkup(createElement(PixelPirate, { decorative: true })),
    );
  const statusPage = process.env.COMPASS_STATUS_PAGE_URL;
  if (statusPage) {
    const url = new URL(statusPage);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.href !== `${url.origin}/`
    ) {
      throw new Error("COMPASS_STATUS_PAGE_URL must be an HTTPS origin.");
    }
    landingHtml = injectServiceStatusDisclosure(landingHtml, url.origin);
    landingHtml = landingHtml.replace(
      "</body>",
      '<script type="module" src="/start/service-status.js"></script>\n</body>',
    );
  }
  if (analyticsDefine) {
    await Bun.build({
      entrypoints: [path.join(landingDir, "analytics.ts")],
      outdir: path.join(outdir, LANDING_ASSET_DIR),
      target: "browser",
      minify: true,
      define: analyticsDefine,
    });
    landingHtml = landingHtml.replace(
      "</body>",
      '<script type="module" src="/start/analytics.js"></script>\n  </body>',
    );
  }
  await Bun.write(path.join(outdir, LANDING_HTML), landingHtml);
  // The landing page is not bundled, so it gets the API base URL from a
  // generated script instead of the bundle's process.env define.
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "config.js"),
    `window.COMPASS_API_BASEURL = ${JSON.stringify(apiBaseUrl)};\n`,
  );
  for (const asset of [
    "crt.css",
    "journey.js",
    "service-status.js",
    "homepage-preview.png",
    "vt323-latin.woff2",
    "vt323-OFL.txt",
    "rubik-latin.woff2",
    "rubik-OFL.txt",
  ]) {
    await Bun.write(
      path.join(outdir, LANDING_ASSET_DIR, asset),
      Bun.file(path.join(landingDir, asset)),
    );
  }

  await copyBujoLanding(outdir, landingDir, statusPage, analyticsDefine);
}

async function copyBujoLanding(
  outdir: string,
  landingDir: string,
  statusPage: string | undefined,
  analyticsDefine: Record<string, string> | undefined,
) {
  const bujoDir = path.join(landingDir, "bujo");
  const bujoOutAssets = path.join(outdir, BUJO_LANDING_ASSET_DIR);
  let bujoHtml = await Bun.file(path.join(landingDir, "bujo.html")).text();

  if (statusPage) {
    const url = new URL(statusPage);
    bujoHtml = injectServiceStatusDisclosure(bujoHtml, url.origin);
    bujoHtml = bujoHtml.replace(
      "</body>",
      `<script type="module" src="/${BUJO_LANDING_ASSET_DIR}/service-status.js"></script>\n</body>`,
    );
    await Bun.write(
      path.join(bujoOutAssets, "service-status.js"),
      Bun.file(path.join(landingDir, "service-status.js")),
    );
  }

  if (analyticsDefine) {
    await Bun.build({
      entrypoints: [path.join(landingDir, "analytics.ts")],
      outdir: bujoOutAssets,
      target: "browser",
      minify: true,
      define: analyticsDefine,
    });
    bujoHtml = bujoHtml.replace(
      "</body>",
      `  <script type="module" src="/${BUJO_LANDING_ASSET_DIR}/analytics.js"></script>\n</body>`,
    );
  }

  await Bun.write(path.join(outdir, BUJO_LANDING_HTML), bujoHtml);
  await Bun.write(
    path.join(bujoOutAssets, "bujo.css"),
    Bun.file(path.join(landingDir, "bujo.css")),
  );

  for (const asset of [
    "hero.svg",
    "tactile.svg",
    "principles.svg",
    "annual.png",
    "sync.svg",
    "og.png",
    "tyler-dane.jpg",
  ]) {
    await Bun.write(
      path.join(bujoOutAssets, asset),
      Bun.file(path.join(bujoDir, asset)),
    );
  }
}
