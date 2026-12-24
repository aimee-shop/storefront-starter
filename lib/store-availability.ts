import { NextResponse, type NextRequest } from 'next/server';
import { STAFF_COOKIE, STAFF_HEADER } from './staff-pass';
import {
  AuthenticationError,
  createStoreAvailabilityProbe,
  isTenantSuspendedError,
  StoreUnavailableError,
  type TenantSuspensionCode,
  UnboundStoreKeyError,
} from '@aimee.shop/sdk/storefront';
import { escapeHtml } from './html';
import { publicStoreId } from './public-config';

/**
 * Store availability gate (requirements/platform-tenant-suspension.md,
 * requirements/store-availability.md STAV-50..55).
 *
 * A suspended or inactive tenant gets a coded 403 from every platform call.
 * An inactive store gets a 403 STORE_NOT_ACTIVE and a store in maintenance a
 * 503 STORE_MAINTENANCE with the merchant's message; the SDK raises both as
 * StoreUnavailableError. Only those answers and a rejected key close the site.
 * A probe that gets no answer (timeout, lost connection, 5xx) says nothing
 * about the store, so the last answer stands and the next check asks again.
 * Middleware probes once per isolate per TTL with the publishable key (the
 * storefront entry is edge-safe) and serves one 503 page on the page routes it
 * runs on, before the full-page cache on every host.
 */

export type StoreUnavailable =
  | { kind: 'suspended'; code: TenantSuspensionCode }
  | { kind: 'inactive' }
  | { kind: 'maintenance'; message: string | null }
  | { kind: 'misconfigured' };

/**
 * Both outcomes are re-probed after this long. Bounds how long the
 * unavailable page outlives a reactivation (contract: at most 30 s).
 */
const PROBE_TTL_MS = 30_000;
const PROBE_TIMEOUT_MS = 2_000;
const RETRY_AFTER_SECONDS = 300;

/** The SDK remembers the verified store binding for this isolate's publishable key. */
let sdkProbe: ReturnType<typeof createStoreAvailabilityProbe> | undefined;

/** The last answer from the API. A probe without an answer does not change it. */
let probe: { result: StoreUnavailable | null; at: number } | undefined;
let inflight: Promise<StoreUnavailable | null> | undefined;

/** The store's state, or a throw when the API gave no answer about it. */
async function probeStore(): Promise<StoreUnavailable | null> {
  const publishableKey = process.env.NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY;
  if (!publishableKey) {
    console.error('[storefront] configuration error: NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY is not set');
    return { kind: 'misconfigured' };
  }
  try {
    sdkProbe ??= createStoreAvailabilityProbe({
      publishableKey,
      baseUrl: process.env.NEXT_PUBLIC_CORE_API_URL,
      storeId: publicStoreId,
      timeout: PROBE_TIMEOUT_MS,
    });
    await sdkProbe();
    return null;
  } catch (error) {
    if (error instanceof UnboundStoreKeyError) {
      console.error(
        '[storefront] configuration error: NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY is not bound to a store'
      );
      return { kind: 'misconfigured' };
    }
    if (isTenantSuspendedError(error)) return { kind: 'suspended', code: error.code };
    if (error instanceof StoreUnavailableError) {
      if (error.code === 'STORE_NOT_ACTIVE') return { kind: 'inactive' };
      const message = error.message.trim();
      return { kind: 'maintenance', message: message ? message : null };
    }
    if (error instanceof AuthenticationError) {
      console.error(
        '[storefront] configuration error: NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY was rejected by the API (401)'
      );
      return { kind: 'misconfigured' };
    }
    throw error;
  }
}

function refresh(): Promise<StoreUnavailable | null> {
  inflight ??= probeStore()
    .then(
      (result) => {
        probe = { result, at: Date.now() };
        return result;
      },
      (error: unknown) => {
        // No answer (STAV-51): keep the last one, and leave its age alone so
        // the next check probes again.
        console.error('[storefront] store availability probe failed', error);
        return probe?.result ?? null;
      }
    )
    .finally(() => {
      inflight = undefined;
    });
  return inflight;
}

function fresh(): StoreUnavailable | null | undefined {
  return probe && Date.now() - probe.at < PROBE_TTL_MS ? probe.result : undefined;
}

// Wait for a cold or expired result before serving any cached document.
// A staff probe has its own transport and never updates the public answer.
export async function staffAccess(pass: string): Promise<boolean> {
  const publishableKey = process.env.NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY;
  if (!publishableKey || !pass) return false;
  try {
    await createStoreAvailabilityProbe({
      publishableKey,
      baseUrl: process.env.NEXT_PUBLIC_CORE_API_URL,
      storeId: publicStoreId,
      timeout: PROBE_TIMEOUT_MS,
      onRequest(request) {
        return { ...request, headers: { ...request.headers, [STAFF_HEADER]: pass } };
      },
    })();
    return true;
  } catch {
    return false;
  }
}

export async function availabilityResponse(request: NextRequest, force = false): Promise<NextResponse | null> {
  const reason = await (force ? checkStoreAvailabilityNow() : recentStoreAvailability());
  if (!reason) return null;
  if (reason.kind !== 'maintenance') return storeUnavailableResponse(reason);
  const pass = request.cookies.get(STAFF_COOKIE)?.value;
  if (pass && await staffAccess(pass)) return null;
  // Render outside the App Router layouts. The server page sets the final
  // HTTP status, even on hosts that discard the rewrite's status.
  const target = new URL('/maintenance-view', request.url);
  const headers = new Headers(request.headers);
  headers.set('x-maintenance-message', encodeURIComponent(reason.message ?? ''));
  return NextResponse.rewrite(target, {
    status: 503,
    headers: { 'Retry-After': String(RETRY_AFTER_SECONDS), 'Cache-Control': 'no-store' },
    request: { headers },
  });
}

/**
 * The last result while it is younger than the TTL, otherwise a probe. For
 * the client check that runs once per document load: off the page's critical
 * path, and at most one shared probe per instance per TTL.
 */
export async function recentStoreAvailability(): Promise<StoreUnavailable | null> {
  const memo = fresh();
  return memo !== undefined ? memo : refresh();
}

/**
 * Always a fresh probe: the /store-unavailable page and the rechecks after a
 * failed render or a suspended cart call.
 */
export function checkStoreAvailabilityNow(): Promise<StoreUnavailable | null> {
  return refresh();
}

const COPY: Record<TenantSuspensionCode, { title: string; body: string }> = {
  TENANT_SUSPENDED: {
    title: 'This store is temporarily unavailable.',
    body: 'Please check back soon.',
  },
  TENANT_NOT_ACTIVE: {
    title: 'This store is not available.',
    body: 'Please check back later.',
  },
};

const NOT_AVAILABLE_COPY = {
  title: 'This store is not available.',
  body: 'Please check back later.',
};

const MAINTENANCE_COPY = {
  title: 'We are down for maintenance.',
  body: 'Please check back soon.',
};

/**
 * The store-unavailable page. 503 + Retry-After so search engines keep the
 * site indexed (never noindex); no-store so reactivation shows straight away.
 * Suspension shows no cause or merchant details; maintenance shows the
 * merchant's own message.
 */
export function storeUnavailableResponse(reason: StoreUnavailable): NextResponse {
  // The maintenance message is merchant-written text: escape it, and keep
  // line breaks.
  const { title, body } =
    reason.kind === 'suspended'
      ? COPY[reason.code]
      : reason.kind === 'inactive' || reason.kind === 'misconfigured'
        ? NOT_AVAILABLE_COPY
        : {
            title: MAINTENANCE_COPY.title,
            body: reason.message
              ? escapeHtml(reason.message).replace(/\r?\n/g, '<br>')
              : MAINTENANCE_COPY.body,
          };
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${reason.kind === 'maintenance' ? 'Maintenance' : 'Store unavailable'}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:#fff;color:#1f1f1f;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
main{max-width:28rem}
h1{margin:0;font-size:1.5rem;line-height:1.3;font-weight:700}
p{margin:.75rem 0 0;color:#5f5f5f}
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${body}</p>
</main>
</body>
</html>`;
  return new NextResponse(html, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': String(RETRY_AFTER_SECONDS),
    },
  });
}
