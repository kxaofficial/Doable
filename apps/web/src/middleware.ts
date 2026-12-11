import { NextResponse, type NextRequest } from "next/server";


const TOKEN_COOKIE = "doable_access_token";

interface AuthMeResponse {
  user?: { id?: string; email?: string; isPlatformAdmin?: boolean };
}

interface SetupStatusResponse {
  setupCompleted?: boolean;
  isPlatformAdmin?: boolean;
}

function loginRedirect(req: NextRequest): NextResponse {
  const url = req.nextUrl.clone();
  const next = req.nextUrl.pathname + req.nextUrl.search;
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(next)}`;
  const res = NextResponse.redirect(url);
  // Defense in depth: clear any stale cookie on the client so a refresh
  // doesn't loop through the same failed check.
  res.cookies.set({
    name: TOKEN_COOKIE,
    value: "",
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  return res;
}

// Recoverable-auth redirect. The access-token cookie was rejected (most
// commonly: it expired — they're only valid 15 min), but the user still holds
// a refresh token in localStorage. Rather than clear the session and bounce
// through /login, send them to a tiny client page that refreshes the access
// token (which re-mirrors a fresh cookie) and returns them to `next`. The
// /auth/refresh route is intentionally NOT in the middleware matcher, so it
// runs client-side without re-gating. We do NOT clear the cookie here.
function refreshRedirect(req: NextRequest): NextResponse {
  const url = req.nextUrl.clone();
  const next = req.nextUrl.pathname + req.nextUrl.search;
  url.pathname = "/auth/refresh";
  url.search = `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(url);
}

// Aligns with /setup/page.tsx: the canonical "needs setup" signal is
// `setup_completed_at IS NULL`. We deliberately do NOT key off "no AI
// providers" — once an admin has finished the wizard, deleting a provider
// (e.g. after an ENCRYPTION_KEY rotation) should send them to
// /admin/ai-providers to re-add it, not bounce them back through the whole
// wizard. Disagreeing on that predicate (middleware = "no provider",
// /setup = "setup_completed_at sealed") produced an infinite /setup ↔ /
// loop in R27 — both checks now share the single source of truth.
async function checkNeedsSetup(token: string): Promise<boolean> {
  const apiUrl =
    process.env.API_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://127.0.0.1:4000";
  const base = apiUrl.replace(/\/+$/, "");
  try {
    const resp = await fetch(`${base}/setup/status`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as SetupStatusResponse;
    if (data?.isPlatformAdmin !== true) return false;
    return data?.setupCompleted !== true;
  } catch {
    return false;
  }
}

type AdminAuthStatus = "admin" | "forbidden" | "expired" | "error";
/**
 * Classify the caller's access-token cookie against /auth/me:
 *   - "admin"     200 + isPlatformAdmin === true
 *   - "forbidden" 200 + authenticated but NOT a platform admin
 *   - "expired"   401/403 — token rejected (most commonly an expired access
 *                 token). Recoverable client-side via the refresh token.
 *   - "error"     network/timeout/other — fail closed (treat as not-admin).
 */
async function classifyAdminAuth(token: string): Promise<AdminAuthStatus> {
  // Prefer an explicit server-side API URL when set (lets the edge talk to a
  // private hostname different from NEXT_PUBLIC_API_URL). Fall back to the
  // public URL so single-host dev/prod setups Just Work.
  const apiUrl =
    process.env.API_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://127.0.0.1:4000";
  try {
    const resp = await fetch(`${apiUrl.replace(/\/+$/, "")}/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        // The edge runtime needs an explicit accept header for some upstreams.
        Accept: "application/json",
      },
      // Edge runtime fetch doesn't support keepalive in middleware; let it
      // open a fresh connection each time. Caching is handled per-request.
      cache: "no-store",
    });
    // A rejected token is recoverable (the client can refresh) — distinguish
    // it from a genuine "you are not an admin" so the gate doesn't log out a
    // user whose access token merely lapsed.
    if (resp.status === 401 || resp.status === 403) return "expired";
    if (!resp.ok) return "error";
    const data = (await resp.json()) as AuthMeResponse;
    return data?.user?.isPlatformAdmin === true ? "admin" : "forbidden";
  } catch {
    // Fail closed on network/timeout — better to bounce than to accidentally
    // serve admin HTML when /auth/me is unreachable.
    return "error";
  }
}

const ADMIN_PATHS = /^\/admin(\/|$)/;
const POST_AUTH_PATHS = /^\/(dashboard|editor\/|projects\/)/;

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(TOKEN_COOKIE)?.value;

  // Published sites (/sites/<dirKey>/...): fetch the API's response and
  // serve it directly, preserving the exact pathname — trailing slash
  // included. The rewrite in next.config.ts loses the trailing slash
  // (Next.js defaults trailingSlash to false), so the API only ever saw
  // the no-slash form, answered 308 to the slash form on this host, and
  // the browser looped. A route handler alone does not fix it: the config
  // rewrite takes precedence over route handlers, so the handler never
  // runs for /sites/*. (A separate proxy.ts does not work either: Next.js
  // refuses to build when both middleware.ts and proxy.ts exist.)
  // Middleware runs before rewrites and sees the URL exactly as the
  // browser sent it — but a rewrite here would hand the API's 308 for
  // the no-slash directory form back to the browser, which would loop
  // (Next.js also normalises the trailing slash away before middleware
  // runs, so the slash form is never seen here). So the directory case
  // is answered directly with the API's slash-form content, and the
  // API's own redirects are followed server-side instead of being
  // passed to the browser. Published sites are public: no auth check.
  //
  // NOTE on the API origin: NEXT_PUBLIC_API_URL is inlined into the edge
  // bundle at build time as the placeholder "__DOABLE_API_URL__" (the
  // runtime entrypoint only replaces it in the Node bundle, not in edge
  // chunks), so a value that is not a real http(s) URL must fall back to
  // the production API origin — passing the placeholder to new URL
  // throws ERR_INVALID_URL and 500s every /sites request.
  if (pathname === "/sites" || pathname.startsWith("/sites/")) {
    const rawApiUrl =
      process.env.API_INTERNAL_URL ??
      process.env.NEXT_PUBLIC_API_URL ??
      "";
    const apiOrigin = /^https?:\/\//.test(rawApiUrl)
      ? rawApiUrl.replace(/\/+$/, "")
      : "https://api.kxaibot.com";
    const segments = pathname.split("/").filter(Boolean);
    const isDirectory = segments.length === 2;
    const upstreamPath = isDirectory
      ? `${pathname.replace(/\/?$/, "/")}${req.nextUrl.search}`
      : `${pathname}${req.nextUrl.search}`;
    const upstreamRes = await fetch(new URL(upstreamPath, apiOrigin), {
      cache: "no-store",
    });
    const headers = new Headers();
    upstreamRes.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (
        lower !== "content-length" &&
        lower !== "connection" &&
        lower !== "transfer-encoding"
      ) {
        headers.set(key, value);
      }
    });
    // For a directory, the browser's address has no trailing slash
    // (Next.js normalises it away before middleware runs). A <base> tag
    // pointing at the slash directory keeps the page's relative asset
    // URLs resolving correctly. Only add one if the page does not
    // already define its own.
    const contentType = upstreamRes.headers.get("content-type") ?? "";
    if (isDirectory && contentType.includes("text/html")) {
      const html = await upstreamRes.text();
      if (!/<base[\s>]/i.test(html)) {
        const base = `<base href="/sites/${segments[1]}/">`;
        const patched = html.replace(
          /<head(\s[^>]*)?>/i,
          (match) => `${match}${base}`,
        );
        if (patched !== html) {
          return new NextResponse(patched, {
            status: upstreamRes.status,
            headers,
          });
        }
      }
      return new NextResponse(html, {
        status: upstreamRes.status,
        headers,
      });
    }
    return new NextResponse(upstreamRes.body, {
      status: upstreamRes.status,
      headers,
    });
  }

  // Marketing landing (`/`): redirect authenticated visitors to /dashboard on
  // the server so a logged-in user who hits `/` (e.g. via the legal pages'
  // "Back to home" link) never sees the marketing page flash before the
  // client-side useEffect redirect fires. See doableinfo/dmca.md.
  //
  // Only cookie *presence* is checked — deliberately no /auth/me round-trip on
  // every landing hit. A stale/expired cookie is caught by the POST_AUTH_PATHS
  // gate on the very next hop (/dashboard), which recovers via the refresh
  // flow. Logged-out visitors (no cookie) fall through to the landing page
  // exactly as today, so SEO and the public marketing page are unaffected.
  if (pathname === "/") {
    if (!token) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (ADMIN_PATHS.test(pathname)) {
    // Gate: must be an authenticated platform admin.
    if (!token) return loginRedirect(req);
    const status = await classifyAdminAuth(token);
    if (status === "admin") return NextResponse.next();
    // Access token lapsed — recover via client refresh, don't log them out.
    if (status === "expired") return NextResponse.next();
    // Validly authenticated but not an admin — send to the dashboard WITHOUT
    // clearing their session; they're legitimately logged in, just not here.
    if (status === "forbidden") {
      const url = req.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return NextResponse.redirect(url);
    }
    // "error" — /auth/me check failed server-side. Let the page load; the
    // admin API still enforces platform-admin on every request.
    return NextResponse.next();
  }

  // Post-auth surfaces: dashboard, editor, projects.
  // Don't redirect /setup itself — would create a redirect loop.
  if (POST_AUTH_PATHS.test(pathname)) {
    if (!token) return loginRedirect(req);
    const isAdmin = (await classifyAdminAuth(token)) === "admin";
    if (isAdmin) {
      const needsSetup = await checkNeedsSetup(token);
      if (needsSetup) {
        const url = req.nextUrl.clone();
        url.pathname = "/setup";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/admin",
    "/admin/:path*",
    "/dashboard",
    "/dashboard/:path*",
    "/editor/:path*",
    "/projects/:path*",
    "/sites",
    "/sites/:path*",
  ],
};
