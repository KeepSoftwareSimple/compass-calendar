import path from "node:path";

const LANDING_CRT_CHROME_IMPORT = '@import "./marketing/marketing-chrome.css";';

/**
 * Static landings load a single crt.css file. Inline shared marketing chrome so
 * /start/crt.css does not depend on a second file that copy-static-assets
 * could forget.
 */
export async function resolveLandingCrtCss(
  landingDir: string,
): Promise<string> {
  const crtPath = path.join(landingDir, "crt.css");
  const crt = await Bun.file(crtPath).text();
  if (!crt.includes(LANDING_CRT_CHROME_IMPORT)) {
    throw new Error("crt.css must import shared marketing chrome");
  }
  const chrome = await Bun.file(
    path.join(landingDir, "marketing/marketing-chrome.css"),
  ).text();
  return crt.replace(LANDING_CRT_CHROME_IMPORT, chrome);
}
