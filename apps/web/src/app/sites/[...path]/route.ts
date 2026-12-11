import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Published sites (/sites/<dirKey>/...) are proxied to the API by this
// route handler, not by a rewrite in next.config.ts. A rewrite loses the
// trailing slash (Next.js defaults trailingSlash to false), so the API
// only ever saw the no-slash form, answered 308 to the slash form on
// this host, and the browser looped. This handler forwards the exact
// pathname the browser requested, trailing slash included.
const apiOrigin = (
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.API_URL ??
  'https://api.kxaibot.com'
).replace(/\/$/, '');

const HOP_BY_HOP = new Set([
  'connection',
  'content-length',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function forwardHeaders(req: NextRequest): Headers {
  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase()) && key.toLowerCase() !== 'host') {
      headers.set(key, value);
    }
  });
  return headers;
}

async function proxySite(req: NextRequest): Promise<NextResponse> {
  const url = new URL(req.url);
  const segments = url.pathname.split('/').filter(Boolean);

  // A bare directory key with no trailing slash is the API's own
  // canonical-slash case: send the browser to the slash form exactly
  // once. The slash form below is proxied (not redirected), so this
  // cannot loop.
  if (segments.length === 2 && !url.pathname.endsWith('/')) {
    const slashUrl = new URL(url);
    slashUrl.pathname += '/';
    return NextResponse.redirect(slashUrl, 308);
  }

  const upstream = new URL(`${url.pathname}${url.search}`, apiOrigin);
  const upstreamRes = await fetch(upstream, {
    method: req.method,
    headers: forwardHeaders(req),
    body:
      req.method === 'GET' || req.method === 'HEAD'
        ? undefined
        : await req.arrayBuffer(),
    redirect: 'manual',
    cache: 'no-store',
  });

  // The API 308s the no-slash directory form. If that ever reaches us,
  // translate the redirect onto this host instead of leaking api.kxaibot.com.
  if ([301, 302, 303, 307, 308].includes(upstreamRes.status)) {
    const location = upstreamRes.headers.get('location');
    if (location) {
      const locationUrl = new URL(location, upstream);
      if (locationUrl.origin === apiOrigin) {
        locationUrl.protocol = url.protocol;
        locationUrl.host = url.host;
      }
      return new NextResponse(null, {
        status: upstreamRes.status,
        headers: { location: locationUrl.toString() },
      });
    }
  }

  const headers = new Headers();
  upstreamRes.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
  });
  return new NextResponse(upstreamRes.body, {
    status: upstreamRes.status,
    headers,
  });
}

export async function GET(req: NextRequest) {
  return proxySite(req);
}

export async function HEAD(req: NextRequest) {
  return proxySite(req);
}
