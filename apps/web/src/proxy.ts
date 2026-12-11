import { NextRequest, NextResponse } from 'next/server';

// Published sites (/sites/<dirKey>/...) are proxied to the API by this
// proxy, not by the rewrite in next.config.ts. That rewrite loses the
// trailing slash (Next.js defaults trailingSlash to false), so the API
// only ever saw the no-slash form, answered 308 to the slash form on
// this host, and the browser looped. A route handler alone does not fix
// it: the config rewrite takes precedence over route handlers, so the
// handler never runs for /sites/*. This proxy runs before rewrites and
// sees the request URL exactly as the browser sent it, trailing slash
// included, and forwards that exact pathname to the API. (The route
// handler at src/app/sites/[...path]/route.ts remains as a fallback
// proxy for the same paths.)
const apiOrigin = (
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.API_URL ??
  'https://api.kxaibot.com'
).replace(/\/$/, '');

export function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const target = new URL(`${url.pathname}${url.search}`, apiOrigin);
  return NextResponse.rewrite(target);
}

export const config = {
  matcher: '/sites/:path*',
};
