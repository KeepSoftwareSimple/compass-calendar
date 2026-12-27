import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LIFE_QUOTES } from "@core/life/life-quotes";
import { PixelPirate } from "@web/components/WelcomeModal/PixelPirate";
import { CompassRose } from "@web/landing/marketing/CompassRose";
import {
  ABOUT_MASTHEAD,
  BUJO_LANDING_MASTHEAD,
  CALENDAR_GUIDE_MASTHEAD,
  CALENDAR_LANDING_MASTHEAD,
  CALENDAR_PRODUCT_MASTHEAD,
  COMPARE_MASTHEAD,
  FOR_INDEX_MASTHEAD,
  GUIDES_MASTHEAD,
  MEET_GUIDE_MASTHEAD,
} from "@web/landing/marketing/marketing-masthead.presets";
import { injectMarketingChrome } from "@web/landing/marketing/render-marketing-chrome";
import { resolveLandingCrtCss } from "@web/landing/resolve-landing-crt-css";
import {
  injectServiceStatusDisclosure,
  wrapStatusDotForStatus,
} from "@web/landing/service-status.markup";
import {
  ABOUT_HTML,
  BUJO_LANDING_ASSET_DIR,
  BUJO_LANDING_HTML,
  CALENDAR_PRODUCT_HTML,
  COMPARE_PAGES,
  FOR_GUIDE_PAGES,
  FOR_INDEX_HTML,
  GUIDES_INDEX_HTML,
  LANDING_ASSET_DIR,
  LANDING_HTML,
  WORK_PERSONAL_GUIDE_HTML,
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
  // Also under /start, which always reaches this app, so the static site
  // (compasscalendar-static) can use this favicon instead of keeping a copy.
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "favicon.ico"),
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
  const statusOrigin = statusPageOrigin();
  const productMenuBundle = await Bun.build({
    entrypoints: [
      path.join(landingDir, "marketing/compass-product-menu.dom.ts"),
    ],
    outdir: path.join(outdir, LANDING_ASSET_DIR),
    target: "browser",
    minify: true,
  });
  const productMenuOutput = productMenuBundle.outputs[0];
  if (!productMenuOutput) {
    throw new Error("marketing-product-menu bundle produced no output");
  }
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "marketing-product-menu.js"),
    await productMenuOutput.text(),
  );

  let landingHtml = injectMarketingChrome(
    await Bun.file(path.join(landingDir, "index.html")).text(),
    { masthead: CALENDAR_LANDING_MASTHEAD, campaign: "homepage" },
  );
  landingHtml = withStatus(landingHtml, statusOrigin).replace(
    "<!-- landing-pirate -->",
    renderToStaticMarkup(createElement(PixelPirate)),
  );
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
  // The empty desktop rotates through the life view's time quotes.
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "life-quotes.js"),
    `window.COMPASS_LIFE_QUOTES = ${JSON.stringify(LIFE_QUOTES)};\n`,
  );
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "crt.css"),
    await resolveLandingCrtCss(landingDir),
  );
  for (const asset of [
    "compass-mark.svg",
    "desktop.js",
    "desktop.css",
    "compare.css",
    "guides.css",
    "service-status.js",
    "public-stats.js",
    "mystery.js",
    "quotes.js",
    "homepage-preview.png",
    "calendar-preview.png",
    "meetings-preview.png",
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

  // Store the small captured guest screens as text sources, then emit normal
  // cacheable WebP files rather than inlining base64 into the marketing page.
  for (const asset of [
    "consultant-pick.webp",
    "consultant-details.webp",
    "consultant-confirm.webp",
  ]) {
    const encoded = await Bun.file(
      path.join(landingDir, `${asset}.base64`),
    ).text();
    await Bun.write(
      path.join(outdir, LANDING_ASSET_DIR, asset),
      Buffer.from(encoded.trim(), "base64"),
    );
  }

  await copyForPages(outdir, landingDir, analyticsDefine, statusOrigin);
}

/**
 * Marketing pages load the homepage's analytics bundle so their visits show
 * up as pageviews. /start/analytics.js is built with the homepage first.
 */
function withAnalytics(
  html: string,
  analyticsDefine: Record<string, string> | undefined,
): string {
  if (!analyticsDefine) return html;
  return html.replace(
    "</body>",
    '<script type="module" src="/start/analytics.js"></script>\n  </body>',
  );
}

/** The status page origin, when COMPASS_STATUS_PAGE_URL is set. */
function statusPageOrigin(): string | undefined {
  const statusPage = process.env.COMPASS_STATUS_PAGE_URL;
  if (!statusPage) return undefined;
  const url = new URL(statusPage);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error("COMPASS_STATUS_PAGE_URL must be an HTTPS origin.");
  }
  return url.origin;
}

/**
 * Every landing toolbar has a small status dot. When a status page is set, the
 * dot shows the live service status on hover and turns yellow during an outage.
 */
function withStatus(html: string, statusOrigin: string | undefined): string {
  const page = wrapStatusDotForStatus(html);
  if (!statusOrigin) return page;
  return injectServiceStatusDisclosure(page, statusOrigin).replace(
    "</body>",
    '<script type="module" src="/start/service-status.js"></script>\n</body>',
  );
}

async function copyForPages(
  outdir: string,
  landingDir: string,
  analyticsDefine: Record<string, string> | undefined,
  statusOrigin: string | undefined,
) {
  await Bun.write(
    path.join(outdir, FOR_INDEX_HTML),
    withAnalytics(
      withStatus(
        injectMarketingChrome(
          await Bun.file(path.join(landingDir, "for.html")).text(),
          { masthead: FOR_INDEX_MASTHEAD, campaign: "for" },
        ),
        statusOrigin,
      ),
      analyticsDefine,
    ),
  );

  const guideCampaignBundle = await Bun.build({
    entrypoints: [
      path.join(landingDir, "guide-campaign.dom.ts"),
      // The fee calculator on /for/consultants.
      path.join(landingDir, "consultant-fees.dom.ts"),
    ],
    outdir: path.join(outdir, LANDING_ASSET_DIR),
    target: "browser",
    minify: true,
  });
  if (!guideCampaignBundle.success || !guideCampaignBundle.outputs.length) {
    throw new Error("guide page bundles produced no output");
  }

  for (const forPage of Object.values(FOR_GUIDE_PAGES)) {
    await Bun.write(
      path.join(outdir, forPage),
      withAnalytics(
        withStatus(
          injectMarketingChrome(
            await Bun.file(
              path.join(landingDir, path.basename(forPage)),
            ).text(),
            { masthead: MEET_GUIDE_MASTHEAD, campaign: "meet" },
          ),
          statusOrigin,
        ),
        analyticsDefine,
      ),
    );
  }

  // Comparison pages are ad landing pages, so they load analytics: the first
  // pageview records the visitor's UTMs and ad click id (see
  // docs/internal/ad-conversions.md). /start/analytics.js is built with the
  // homepage before this runs.
  for (const comparePage of Object.values(COMPARE_PAGES)) {
    const html = withStatus(
      injectMarketingChrome(
        await Bun.file(path.join(landingDir, comparePage)).text(),
        { masthead: COMPARE_MASTHEAD, campaign: "meet" },
      ),
      statusOrigin,
    );
    await Bun.write(
      path.join(outdir, comparePage),
      withAnalytics(html, analyticsDefine),
    );
  }

  await Bun.write(
    path.join(outdir, ABOUT_HTML),
    withAnalytics(
      withStatus(
        injectMarketingChrome(
          await Bun.file(path.join(landingDir, ABOUT_HTML)).text(),
          { masthead: ABOUT_MASTHEAD, campaign: "about" },
        ),
        statusOrigin,
      ),
      analyticsDefine,
    ),
  );

  await Bun.write(
    path.join(outdir, CALENDAR_PRODUCT_HTML),
    withAnalytics(
      withStatus(
        injectMarketingChrome(
          (
            await Bun.file(path.join(landingDir, CALENDAR_PRODUCT_HTML)).text()
          ).replaceAll(
            "<!-- compass-rose -->",
            renderToStaticMarkup(createElement(CompassRose)),
          ),
          { masthead: CALENDAR_PRODUCT_MASTHEAD, campaign: "calendar_product" },
        ),
        statusOrigin,
      ),
      analyticsDefine,
    ),
  );
  await copyCalendarProductAssets(outdir, landingDir);

  await Bun.write(
    path.join(outdir, GUIDES_INDEX_HTML),
    withAnalytics(
      withStatus(
        injectMarketingChrome(
          await Bun.file(path.join(landingDir, GUIDES_INDEX_HTML)).text(),
          { masthead: GUIDES_MASTHEAD, campaign: "about" },
        ),
        statusOrigin,
      ),
      analyticsDefine,
    ),
  );

  await Bun.write(
    path.join(outdir, WORK_PERSONAL_GUIDE_HTML),
    withAnalytics(
      withStatus(
        injectMarketingChrome(
          await Bun.file(
            path.join(landingDir, WORK_PERSONAL_GUIDE_HTML),
          ).text(),
          { masthead: CALENDAR_GUIDE_MASTHEAD, campaign: "calendar_product" },
        ),
        statusOrigin,
      ),
      analyticsDefine,
    ),
  );

  const bujoDir = path.join(landingDir, "bujo");
  const bujoOutAssets = path.join(outdir, BUJO_LANDING_ASSET_DIR);
  let bujoHtml = withStatus(
    injectMarketingChrome(
      await Bun.file(path.join(landingDir, "bujo.html")).text(),
      { masthead: BUJO_LANDING_MASTHEAD, campaign: "bujo" },
    ),
    statusOrigin,
  );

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
    "hero.png",
    "tactile.png",
    "principles.png",
    "annual.png",
    "sync.png",
    "og.png",
    "tyler-dane.jpg",
  ]) {
    await Bun.write(
      path.join(bujoOutAssets, asset),
      Bun.file(path.join(bujoDir, asset)),
    );
  }
}

/** The /calendar page's stylesheet and its practice-week script. */
async function copyCalendarProductAssets(outdir: string, landingDir: string) {
  const assetDir = path.join(landingDir, "calendar-product");
  const bundle = await Bun.build({
    entrypoints: [path.join(assetDir, "calendar-product.dom.ts")],
    target: "browser",
    minify: true,
  });
  const output = bundle.outputs[0];
  if (!bundle.success || !output) {
    throw new Error("calendar-product bundle produced no output");
  }
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "calendar-product.js"),
    await output.text(),
  );
  await Bun.write(
    path.join(outdir, LANDING_ASSET_DIR, "calendar-product.css"),
    Bun.file(path.join(assetDir, "calendar-product.css")),
  );
}
