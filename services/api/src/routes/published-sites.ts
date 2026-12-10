/**

 * Published Sites Routes
 *
 * Serves path-topology published sites (see deploy/topology.ts) from
 * SITES_DIR under /sites/<dirKey>/... — the API-side equivalent of the
 * Caddy block in deployment/docker/Caddyfile:
 *
 *   @published path_regexp pub ^/sites/(?P<slug>[^/]+)/
 *   handle @published {
 *     root * /srv/sites
 *     uri strip_prefix /sites
 *     try_files {path} /{re.pub.slug}/index.html
 *     file_server
 *   }
 *
 * On hosts without Caddy in front of the API (e.g. Render, where the web
 * service proxies /sites/* here via a Next.js rewrite), this route is what
 * actually serves the files the doable-path adapter wrote to
 * SITES_DIR/<dirKey>/.
 *
 * Semantics:
 *   GET /sites/<dirKey>            → 308 to /sites/<dirKey>/ (Caddy parity)
 *   GET /sites/<dirKey>/           → SITES_DIR/<dirKey>/index.html
 *   GET /sites/<dirKey>/<file>     → the file, with its content type
 *   GET /sites/<dirKey>/<spa/route> (no file extension, no such file)
 *                                  → SITES_DIR/<dirKey>/index.html (SPA fallback)
 *   Unknown <dirKey>, missing file WITH an extension, traversal attempts,
 *   and dotfiles                   → 404 JSON (never the web app's 404 page)
 *
 * One deliberate divergence from Caddy's blanket try_files fallback: a
 * missing path that carries a file extension returns 404 instead of
 * index.html, so a stale hashed-asset URL fails loudly instead of
 * receiving HTML the browser then rejects as a module/script.
 */

import { Hono, type Context } from "hono";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { getMimeType } from "hono/utils/mime";
import { SITES_DIR } from "../deploy/adapters/doable-cloud.js";

export const publishedSitesRoutes = new Hono({ strict: false });

const SITES_ROOT = path.resolve(SITES_DIR);

// dirKeys are generated subdomains (lowercase words + random suffix, with an
// optional "p-" preview prefix). Reject anything that could double as a
// path segment trick: no leading dot, no separators, no empty value.
const DIR_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function notFound(c: Context) {
  return c.json({ error: "Published site not found" }, 404);
}

async function serveFile(c: Context, filePath: string) {
  const [data, fileStat] = await Promise.all([readFile(filePath), stat(filePath)]);
  const ext = path.extname(filePath).toLowerCase();
  let contentType = getMimeType(ext) ?? "application/octet-stream";
  if (
    !contentType.includes("charset") &&
    (contentType.startsWith("text/") ||
      contentType === "application/javascript" ||
      contentType === "application/json")
  ) {
    contentType += "; charset=utf-8";
  }
  const isIndex = path.basename(filePath) === "index.html";
  const headers = {
    "Content-Type": contentType,
    "Content-Length": String(fileStat.size),
    // index.html must revalidate so a republish is picked up immediately;
    // built assets are content-hashed by Vite, so they can cache briefly.
    "Cache-Control": isIndex ? "no-cache" : "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  if (c.req.method === "HEAD") {
    return c.body(null, 200, headers);
  }
  return c.body(data, 200, headers);
}

publishedSitesRoutes.on(["GET", "HEAD"], "/*", async (c) => {
  // This router is mounted at "/sites" (see routes.ts), so c.req.path is
  // the full "/sites/<dirKey>/<rest...>" path.
  const rawPath = c.req.path;
  // c.req.path is normalised by Hono's strict:false routing — the trailing
  // slash is stripped before the handler runs, so it can never report
  // whether the client asked for the slash form. Deciding the redirect
  // below from rawPath made /sites/<dirKey>/ 308 to itself forever
  // (verified locally + live). The raw request URL keeps the exact path.
  const urlPath = new URL(c.req.url).pathname;
  const rest = rawPath.replace(/^\/sites\/?/, "");
  const segments = rest.split("/").filter((s) => s.length > 0);
  const dirKey = segments[0];

  if (!dirKey || !DIR_KEY_RE.test(dirKey)) {
    return notFound(c);
  }

  // Canonicalise the bare site root to a trailing slash so the SPA's
  // absolute base (/sites/<dirKey>/) lines up — mirrors the Caddyfile's
  // @published_noslash 308 redirect.
  if (segments.length === 1 && !urlPath.endsWith("/")) {
    return c.redirect(`${urlPath}/`, 308);
  }

  const siteRoot = path.resolve(SITES_ROOT, dirKey);
  if (!siteRoot.startsWith(SITES_ROOT + path.sep)) {
    return notFound(c);
  }

  // Decode + validate each remaining segment. Anything that decodes to a
  // dot-segment, a dotfile, or something containing a separator is refused
  // outright rather than resolved.
  const subSegments: string[] = [];
  for (const rawSeg of segments.slice(1)) {
    let seg: string;
    try {
      seg = decodeURIComponent(rawSeg);
    } catch {
      return notFound(c);
    }
    if (
      seg === "." ||
      seg === ".." ||
      seg.startsWith(".") ||
      seg.includes("/") ||
      seg.includes("\\") ||
      seg.includes("\0")
    ) {
      return notFound(c);
    }
    subSegments.push(seg);
  }

  const siteStat = await stat(siteRoot).catch(() => null);
  if (!siteStat || !siteStat.isDirectory()) {
    return notFound(c);
  }

  const target = path.resolve(siteRoot, ...subSegments);
  if (target !== siteRoot && !target.startsWith(siteRoot + path.sep)) {
    return notFound(c);
  }

  const targetStat = await stat(target).catch(() => null);

  if (targetStat?.isDirectory()) {
    const indexPath = path.join(target, "index.html");
    const indexStat = await stat(indexPath).catch(() => null);
    if (indexStat?.isFile()) {
      return serveFile(c, indexPath);
    }
    return notFound(c);
  }

  if (targetStat?.isFile()) {
    return serveFile(c, target);
  }

  // SPA fallback: extensionless paths that don't map to a file are
  // client-side routes — serve the site's index.html (Caddy try_files
  // parity). Paths WITH an extension that miss are genuine 404s.
  const last = subSegments[subSegments.length - 1] ?? "";
  if (!path.extname(last)) {
    const indexPath = path.join(siteRoot, "index.html");
    const indexStat = await stat(indexPath).catch(() => null);
    if (indexStat?.isFile()) {
      return serveFile(c, indexPath);
    }
  }

  return notFound(c);
});
