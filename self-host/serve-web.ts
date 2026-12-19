import { COMPRESSIBLE_STATIC_TYPES } from "../apps/calendar-web/compressible-static-types";
import {
  FRAMEABLE_PAGE_CSP,
  isBareMeetLandingPath,
  isFrameableGuestBookingPath,
  isGuestMeetStaticPath,
} from "../apps/calendar-web/guest-meet-static-path";
import {
  forPageHtml,
  isHomepageRequest,
  LANDING_HTML,
  redirectLegacyLanding,
} from "../apps/calendar-web/landing-static-path";
import {
  isCalendarSpaPath,
  selfCanonicalPath,
} from "../apps/calendar-web/spa-route-path";
import { type Stats } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const DEFAULT_PORT = 9080;
const MAX_PORT = 65535;
const MIN_PORT = 0; // 0 lets the OS pick a free port; the ready line reports it.

const port = parsePort(process.env.WEB_PORT);
const root =
  process.env.WEB_ROOT || path.resolve(import.meta.dir, "../build/web");
// booking-web shares this server and must SPA-fallback its own /meet routes;
// calendar-web must not.
const servesGuestMeet = process.env.WEB_SERVES_GUEST_MEET === "true";
const textTypes: Record<string, string> = COMPRESSIBLE_STATIC_TYPES;

const STATIC_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

type ContentEncoding = "br" | "gzip";

const ENCODING_EXTENSIONS: Record<ContentEncoding, string> = {
  br: ".br",
  gzip: ".gz",
};

// build.ts's precompressBuildOutput() writes these next to compressible
// outputs. Parsed without q-value weighting since this server only ever
// picks the strongest of two candidates, not a ranked list.
function pickEncoding(acceptEncoding: string | null): ContentEncoding | null {
  if (!acceptEncoding) {
    return null;
  }

  const accepted = new Set(
    acceptEncoding
      .split(",")
      .map((part) => part.trim())
      .filter((part) => !/;\s*q=0(\.0+)?$/.test(part))
      .map((part) => part.split(";")[0]?.trim().toLowerCase()),
  );

  if (accepted.has("br")) {
    return "br";
  }
  if (accepted.has("gzip")) {
    return "gzip";
  }
  return null;
}

function badRequest(): Response {
  return new Response("Bad Request", { status: 400 });
}

function cacheControl(filePath: string): string {
  // Only Bun's split chunks (chunk-<hash>.js and their .js.map) are
  // content-hashed, so their URLs change with their content. Everything else
  // keeps a stable name across deploys while its content changes — including
  // index.js, index.css, and index.js.map — and must revalidate via the
  // ETag/Last-Modified sent below.
  return path.basename(filePath).startsWith("chunk-")
    ? "public, max-age=31536000, immutable"
    : "no-cache";
}

function contentType(filePath: string): string | undefined {
  return textTypes[path.extname(filePath)];
}

async function fileResponse(
  request: Request,
  filePath: string,
  resolvedRoot: string,
): Promise<Response | null> {
  let resolvedFilePath: string;
  let fileStat: Stats;

  try {
    resolvedFilePath = await realpath(filePath);

    if (!isInsideRoot(resolvedRoot, resolvedFilePath)) {
      return null;
    }

    fileStat = await stat(resolvedFilePath);

    if (!fileStat.isFile()) {
      return null;
    }
  } catch {
    return null;
  }

  const type = contentType(filePath);
  const etag = `"${fileStat.size.toString(16)}-${fileStat.mtimeMs.toString(16)}"`;
  const headers: Record<string, string> = {
    ...STATIC_SECURITY_HEADERS,
    ...(type ? { "Content-Type": type } : {}),
    "Cache-Control": cacheControl(resolvedFilePath),
    ETag: etag,
    "Last-Modified": fileStat.mtime.toUTCString(),
    Vary: "Accept-Encoding",
  };

  if (isNotModified(request, etag, fileStat.mtimeMs)) {
    return new Response(null, { status: 304, headers });
  }

  const encoding = pickEncoding(request.headers.get("accept-encoding"));
  const compressed = encoding
    ? await compressedSibling(resolvedFilePath, encoding)
    : null;

  if (compressed) {
    return new Response(Bun.file(compressed), {
      headers: { ...headers, "Content-Encoding": encoding },
    });
  }

  return new Response(Bun.file(resolvedFilePath), { headers });
}

async function compressedSibling(
  resolvedFilePath: string,
  encoding: ContentEncoding,
): Promise<string | null> {
  const siblingPath = `${resolvedFilePath}${ENCODING_EXTENSIONS[encoding]}`;

  try {
    const siblingStat = await stat(siblingPath);
    return siblingStat.isFile() ? siblingPath : null;
  } catch {
    return null;
  }
}

const CANONICAL_LINK = /(<link\s+rel="canonical"\s+href=")([^"]*)(")/;

// index.html ships a homepage canonical. For self-canonical pages, serve the
// same shell with that one href pointed at the page itself, so the initial
// HTML is right for crawlers. The variant gets its own ETag so a cached
// homepage shell is never revalidated as this page's.
async function selfCanonicalIndexResponse(
  request: Request,
  indexPath: string,
  resolvedRoot: string,
  canonicalPath: string,
): Promise<Response | null> {
  const raw = await fileResponse(
    new Request(request.url),
    indexPath,
    resolvedRoot,
  );
  if (!raw) {
    return null;
  }

  const html = (await raw.text()).replace(
    CANONICAL_LINK,
    (_match, start: string, href: string, end: string) =>
      `${start}${new URL(canonicalPath, href).href}${end}`,
  );
  const headers = new Headers(raw.headers);
  headers.delete("content-length");
  const etag = `${(headers.get("etag") ?? '""').slice(0, -1)}-${canonicalPath.slice(1)}"`;
  headers.set("ETag", etag);

  const mtimeMs = Date.parse(headers.get("last-modified") ?? "");
  if (isNotModified(request, etag, Number.isNaN(mtimeMs) ? 0 : mtimeMs)) {
    return new Response(null, { status: 304, headers });
  }

  const encoding = pickEncoding(request.headers.get("accept-encoding"));
  if (encoding) {
    headers.set("Content-Encoding", encoding);
    const body = encoding === "br" ? brotliCompressSync(html) : gzipSync(html);
    return new Response(body, { headers });
  }

  return new Response(html, { headers });
}

// Hosts embed their booking page on their own site in an iframe, so the
// guest booking shell drops SAMEORIGIN and allows any frame ancestor.
// Every other page and asset keeps the static default.
function frameableResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.delete("X-Frame-Options");
  headers.set("Content-Security-Policy", FRAMEABLE_PAGE_CSP);
  return new Response(response.body, { status: response.status, headers });
}

function isInsideRoot(resolvedRoot: string, resolvedPath: string): boolean {
  const relativePath = path.relative(resolvedRoot, resolvedPath);

  return (
    relativePath === "" ||
    (!relativePath.startsWith("..") && !path.isAbsolute(relativePath))
  );
}

function isNotModified(
  request: Request,
  etag: string,
  mtimeMs: number,
): boolean {
  const ifNoneMatch = request.headers.get("if-none-match");

  if (ifNoneMatch !== null) {
    return ifNoneMatch.trim().replace(/^W\//, "") === etag;
  }

  const ifModifiedSince = Date.parse(
    request.headers.get("if-modified-since") ?? "",
  );

  // HTTP dates carry whole seconds, so compare mtime at second precision.
  return (
    !Number.isNaN(ifModifiedSince) &&
    Math.floor(mtimeMs / 1000) * 1000 <= ifModifiedSince
  );
}

function parsePort(portValue: string | undefined): number {
  if (portValue === undefined) {
    return DEFAULT_PORT;
  }

  if (!/^\d+$/.test(portValue)) {
    return rejectPort(portValue);
  }

  const parsedPort = Number(portValue);

  if (
    !Number.isSafeInteger(parsedPort) ||
    parsedPort < MIN_PORT ||
    parsedPort > MAX_PORT
  ) {
    return rejectPort(portValue);
  }

  return parsedPort;
}

function rejectPort(portValue: string): never {
  console.error(
    `Invalid WEB_PORT "${portValue}". Expected an integer from 0 to 65535.`,
  );
  process.exit(1);
}

const server = Bun.serve({
  hostname: "0.0.0.0",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    let pathname: string;

    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return badRequest();
    }

    if (pathname.includes("\0")) {
      return badRequest();
    }

    if (pathname.endsWith(".br") || pathname.endsWith(".gz")) {
      return new Response("Not Found", { status: 404 });
    }

    const safePath = path
      .normalize(pathname)
      .replace(/^(\.\.(\/|\\|$))+/, "")
      .replace(/^\/+/, "");
    let resolvedRoot: string;

    try {
      resolvedRoot = await realpath(root);
    } catch {
      return new Response("Compass web build not found", { status: 500 });
    }

    const indexResponse = await fileResponse(
      request,
      path.join(root, "index.html"),
      resolvedRoot,
    );

    if (!indexResponse) {
      return new Response("Compass web build not found", { status: 500 });
    }

    if (!servesGuestMeet) {
      const redirect = redirectLegacyLanding(url);
      if (redirect) return redirect;
    }

    if (!servesGuestMeet && isHomepageRequest(url)) {
      const landingResponse = await fileResponse(
        request,
        path.join(root, LANDING_HTML),
        resolvedRoot,
      );
      if (landingResponse) {
        return landingResponse;
      }
    }

    const forPage = servesGuestMeet ? undefined : forPageHtml(url);
    if (forPage) {
      const forResponse = await fileResponse(
        request,
        path.join(root, forPage),
        resolvedRoot,
      );
      if (forResponse) {
        return forResponse;
      }
    }

    const requestedPath = path.join(root, safePath || "index.html");
    const staticResponse = await fileResponse(
      request,
      requestedPath,
      resolvedRoot,
    );

    if (staticResponse) {
      return staticResponse;
    }

    if (path.extname(safePath)) {
      return new Response("Not Found", { status: 404 });
    }

    if (!servesGuestMeet && isGuestMeetStaticPath(pathname)) {
      return new Response("Not Found", { status: 404 });
    }

    if (servesGuestMeet && isBareMeetLandingPath(pathname)) {
      const landingResponse = await fileResponse(
        request,
        path.join(root, "meet-landing.html"),
        resolvedRoot,
      );
      if (landingResponse) {
        return landingResponse;
      }
    }

    // Unknown paths still get the SPA shell (it renders the NotFound view)
    // but with a real 404 so crawlers do not index them. booking-web routes
    // its own paths client-side, so it keeps the plain fallback.
    if (!servesGuestMeet && !isCalendarSpaPath(pathname)) {
      // Never answer a 404 with an empty 304: always send the full shell.
      const unconditional = new Request(request.url, {
        headers: {
          "accept-encoding": request.headers.get("accept-encoding") ?? "",
        },
      });
      const notFound = await fileResponse(
        unconditional,
        path.join(root, "index.html"),
        resolvedRoot,
      );
      return new Response(notFound?.body ?? "Not Found", {
        status: 404,
        headers: notFound?.headers,
      });
    }

    const canonicalPath = servesGuestMeet ? null : selfCanonicalPath(pathname);
    if (canonicalPath) {
      const canonicalResponse = await selfCanonicalIndexResponse(
        request,
        path.join(root, "index.html"),
        resolvedRoot,
        canonicalPath,
      );
      if (canonicalResponse) {
        return canonicalResponse;
      }
    }

    if (servesGuestMeet && isFrameableGuestBookingPath(pathname)) {
      return frameableResponse(indexResponse);
    }

    return indexResponse;
  },
});

// serve-web.test.ts waits for this exact line and reads the bound port from it.
console.log(`Compass web server listening on http://0.0.0.0:${server.port}`);
