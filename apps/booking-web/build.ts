import { injectModulePreloads } from "@web-build/inject-module-preloads";
import { postcssPlugin } from "@web-build/plugins/postcss.plugin";
import { copyStaticAssets } from "./copy-static-assets";
import path from "node:path";

const bundleNodeEnv =
  process.env.NODE_ENV === "development" ? "development" : "production";
if (process.env.NODE_ENV !== bundleNodeEnv) {
  const child = Bun.spawn([process.execPath, import.meta.path], {
    env: { ...process.env, NODE_ENV: bundleNodeEnv },
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  });
  process.exit(await child.exited);
}

const OUTDIR = path.resolve(import.meta.dir, "../../build/booking-web");

const define: Record<string, string> = {
  "process.env": JSON.stringify({
    NODE_ENV: bundleNodeEnv,
    COMPASS_NODE_ENV: bundleNodeEnv,
    API_BASEURL: process.env.API_BASEURL ?? "http://localhost:3000/api",
    POSTHOG_KEY: process.env.POSTHOG_KEY ?? "",
    POSTHOG_HOST: process.env.POSTHOG_HOST ?? "",
    PORT: process.env.PORT ?? "3000",
    // Public status page for the uptime record on /meet; empty hides it.
    COMPASS_STATUS_PAGE_URL: process.env.COMPASS_STATUS_PAGE_URL ?? "",
  }),
  BUILD_VERSION: JSON.stringify(process.env.BUILD_VERSION ?? "production"),
};

console.log("[booking-web] building...");

const result = await Bun.build({
  entrypoints: [path.resolve(import.meta.dir, "src/index.tsx")],
  // Bundle under /meet/ so every asset URL stays inside the path the proxy
  // routes to booking-web. Root /index.js belongs to calendar-web.
  outdir: path.join(OUTDIR, "meet"),
  target: "browser",
  sourcemap: "external",
  minify: true,
  splitting: true,
  define,
  plugins: [postcssPlugin],
  publicPath: "/meet/",
  metafile: true,
});

if (!result.success) {
  console.error("[booking-web] build failed:");
  for (const message of result.logs) {
    console.error(message);
  }
  process.exit(1);
}

await copyStaticAssets(OUTDIR);

/**
 * Lazy route chunks that still run on a host's booking page load. BookingRoot
 * is the root route's component, so every page renders it. PublicBookingPage
 * is the page guests reach from a host's link (and from ads); preloading it
 * saves the round trip the router would otherwise make for it after React
 * boots. Cancel, reschedule, and confirmation pages share most of its
 * closure, so the extra fetch there is small.
 */
const BOOKING_ALWAYS_BOOT_SOURCES = [
  "src/components/BookingRoot.tsx",
  "src/booking/PublicBookingPage.tsx",
];

// Host pages use a separate shell and preload the guest booking route.
const preloaded = await injectModulePreloads(
  OUTDIR,
  result.metafile,
  BOOKING_ALWAYS_BOOT_SOURCES,
  "/meet/",
);
console.log(
  `[booking-web] ${preloaded.length} boot chunks modulepreloaded in index.html`,
);

// The public product landing has its own HTML and route. Preload only its
// route's critical graph here, not the public booking page.
const landingPreloaded = await injectModulePreloads(
  OUTDIR,
  result.metafile,
  ["src/components/BookingRoot.tsx", "src/landing/MeetLandingPage.tsx"],
  "/meet/",
  "meet-landing.html",
  ["src/app.bootstrap.tsx"],
);
console.log(
  `[booking-web] ${landingPreloaded.length} boot chunks modulepreloaded in meet-landing.html`,
);

console.log(`[booking-web] build complete → ${OUTDIR}`);
