import { availabilityResponse } from '@/lib/store-availability';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import cspOriginsSnapshot from '@/lib/apps/csp/app-script-origins.generated.json';
import { buildStorefrontCsp, parseScriptCspOrigins } from '@/lib/apps/csp/build-csp';
import {
  isRestrictedPath,
  normalizePathname,
  resolveRestrictedPathPrefixes,
} from '@/lib/apps/scripts/verify/page-scope';
import { GEO_COUNTRY_COOKIE, normalizeCountryCode } from '@/lib/geo-country';
import {
  BLOCK_PREVIEW_PATH,
  BLOCK_PREVIEW_STATUS_PATH,
  blockPreviewAdminOrigins,
} from '@aimee.shop/blocks/preview';
import { CART_DEEP_LINK_PATH } from '@aimee.shop/sdk/storefront';
import { RESET_LINK_START_PATH } from '@/lib/reset-link';
import { CART_INTENT_TARGET_HEADER } from '@/lib/cart-intent/target';
import { redirectKeepingQuery } from '@/lib/redirect-keeping-query';

/**
 * Per-request CSP with nonce. Edge-safe: app script origins come from a
 * committed build snapshot (static import), never node:fs.
 *
 * Restricted paths (checkout, auth, payment settings) are force-dynamic and
 * get a strict nonce'd script-src with app script origins excluded. Other
 * routes may be statically prerendered, so they use 'unsafe-inline' + host
 * allowlist (a per-request nonce cannot be attached to prerendered inline
 * bootstrap scripts).
 *
 * The CSP is set on the REQUEST headers as well: that is how the Next.js
 * App Router extracts the nonce and applies it to its own inline scripts on
 * dynamically rendered routes.
 */

// Env is read directly here (not via lib/config.ts): the Edge runtime cannot
// import the 'server-only' config module. Only NEXT_PUBLIC_* and the
// APPS_EXTRA_RESTRICTED_PATH_PREFIXES list are consumed -- no secrets.
function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function connectExtra(): string[] {
  const extra = new Set<string>(['https://api.stripe.com', 'https://js.stripe.com']);
  const api = originOf(process.env.NEXT_PUBLIC_CORE_API_URL);
  if (api) extra.add(api);
  // Customer auth calls the regional Cognito IDP endpoint directly.
  const region = process.env.NEXT_PUBLIC_AIMEE_COGNITO_USER_POOL_ID?.split('_')[0];
  if (region && /^[a-z]{2}-[a-z]+-\d$/.test(region)) {
    extra.add(`https://cognito-idp.${region}.amazonaws.com`);
  }
  return [...extra];
}

function imgExtra(): string[] {
  const extra = new Set<string>();
  const api = originOf(process.env.NEXT_PUBLIC_CORE_API_URL);
  if (api) extra.add(api);
  for (const entry of (process.env.NEXT_PUBLIC_IMAGE_ORIGINS ?? '').split(',')) {
    const origin = originOf(entry.trim() || undefined);
    if (origin?.startsWith('https://')) extra.add(origin);
  }
  return [...extra];
}

const APP_SCRIPT_ORIGINS = parseScriptCspOrigins(cspOriginsSnapshot);
const RESTRICTED_PREFIXES = resolveRestrictedPathPrefixes(
  process.env.APPS_EXTRA_RESTRICTED_PATH_PREFIXES,
);
const CONNECT_EXTRA = connectExtra();
const IMG_EXTRA = imgExtra();
// Admin origins for the custom block preview, from the Aimee API URL.
const BLOCK_PREVIEW_ADMIN_ORIGINS = blockPreviewAdminOrigins(process.env.NEXT_PUBLIC_CORE_API_URL);

export async function middleware(request: NextRequest) {
  const pathname = normalizePathname(request.nextUrl.pathname);
  // Block preview status: public JSON with its own headers from the package
  // handler. No CSP, frame or cookie handling applies.
  if (pathname === BLOCK_PREVIEW_STATUS_PATH) return NextResponse.next();
  // The emailed reset link only redirects, and sets its own Referrer-Policy so
  // the token in its address is not sent on.
  if (pathname === RESET_LINK_START_PATH) return NextResponse.next();
  if (
    !pathname.startsWith('/api/') &&
    !pathname.startsWith('/.well-known/') &&
    !/^\/brand\/[^/]+\.(svg|png)$/.test(pathname) &&
    pathname !== '/apps-fixtures/reference-script.js' &&
    pathname !== BLOCK_PREVIEW_PATH
  ) {
    const unavailable = await availabilityResponse(request);
    if (unavailable) return unavailable;
    if (pathname === '/maintenance-view') return new NextResponse(null, { status: 404 });
  }
  const redirected = await redirectKeepingQuery(request);
  if (redirected) return redirected;

  // Block preview page: framable only by the admin origins for this API URL,
  // strict nonce'd scripts with no app script origins (the route is
  // force-dynamic), no form posts, not indexed. With no admin origins the page
  // 404s under the default policy.
  const blockPreview =
    BLOCK_PREVIEW_ADMIN_ORIGINS.length > 0 && pathname === BLOCK_PREVIEW_PATH;
  const restricted =
    blockPreview || isRestrictedPath(request.nextUrl.pathname, RESTRICTED_PREFIXES);
  const nonce = restricted ? btoa(crypto.randomUUID()) : undefined;
  const csp = buildStorefrontCsp({
    nonce,
    appScriptOrigins: APP_SCRIPT_ORIGINS,
    restricted,
    connectExtra: CONNECT_EXTRA,
    imgExtra: IMG_EXTRA,
    ...(blockPreview && {
      frameAncestors: BLOCK_PREVIEW_ADMIN_ORIGINS,
      formAction: ["'none'"],
    }),
  });

  const requestHeaders = new Headers(request.headers);
  // CSP (with nonce) on request headers is how the App Router extracts the
  // nonce for its own inline scripts -- no separate x-nonce header.
  requestHeaders.set('content-security-policy', csp);

  // Cart deep link: hand the raw path and query (as sent, not reserialized) to
  // the read-only confirmation page. Never trust an inbound copy of the header.
  requestHeaders.delete(CART_INTENT_TARGET_HEADER);
  const cartDeepLink = pathname === CART_DEEP_LINK_PATH;
  if (cartDeepLink) {
    const raw = new URL(request.url);
    requestHeaders.set(CART_INTENT_TARGET_HEADER, `${raw.pathname}${raw.search}`);
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (blockPreview) {
    // CSP frame-ancestors carries the admin origins; X-Frame-Options cannot.
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  }
  if (cartDeepLink) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  // Geo country for cart market resolution (Vercel / Cloudflare edge headers).
  // Client reads this cookie when no explicit market picker selection exists.
  const geoRaw =
    request.headers.get('x-vercel-ip-country') ??
    request.headers.get('cf-ipcountry');
  const geoCountry = normalizeCountryCode(geoRaw);
  // Skip edge placeholders: XX = unknown, T1 = Tor exit. The block preview
  // sets no cookies.
  if (!blockPreview && geoCountry && geoCountry !== 'XX' && geoCountry !== 'T1') {
    response.cookies.set(GEO_COUNTRY_COOKIE, geoCountry, {
      path: '/',
      sameSite: 'lax',
      // Hint only; preference store may override. 1 day is enough for a session.
      maxAge: 60 * 60 * 24,
    });
  }

  return response;
}

// Every document goes through the gate before ISR or a CDN cache hit.
export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
