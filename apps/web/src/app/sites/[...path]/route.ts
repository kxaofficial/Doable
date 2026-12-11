import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Published sites (/sites/<dirKey>/...) are proxied to the API by this
// route handler, not by a rewrite in next.config.ts. A rewrite loses the
// trailing slash (Next.js defaults trailingSlash to false), so the API
// only ever saw the no-slash form, answered 308 to the slash form on
// this host, and the browser looped. This handler therefore never
// redirects the browser: a directory request is answered directly with
// the API's slash-form content. (A 308 to the slash form would loop just
// the same, because Next.js also normalises the trailing slash before a
// route handler runs.)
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
  const isDirectory = segments.length === 2;

  // A bare directory key is the API's canonical-slash case: fetch the
  // slash form upstream and serve it directly, with no browser redirect.
  const upstreamPath = isDirectory
    ? `${url.pathname.replace(/\/?$/, '/')}${url.search}`
    : `${url.pathname}${url.search}`;
  const upstream = new URL(upstreamPath, apiOrigin);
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
  headers.set('x-kxai-sites-proxy', 'route-handler');

  // For a directory, the browser's address may have no trailing slash
  // (Next.js normalises it away before this handler runs). A <base> tag
  // pointing at the slash directory keeps the page's relative asset URLs
  // resolving correctly at either address. Only add one if the page does
  // not already define its own.
  const contentType = upstreamRes.headers.get('content-type') ?? '';
  if (isDirectory && contentType.includes('text/html')) {
    const html = await upstreamRes.text();
    if (!/<base[\s>]/i.test(html)) {
      const base = `<base href="/sites/${segments[1]}/">`;
      const patched = html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}${base}`);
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

export async function GET(req: NextRequest) {
  return proxySite(req);
}

export async function HEAD(req: NextRequest) {
  return proxySite(req);
}
