import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createStorefrontClient, NotFoundError } from '@aimee.shop/sdk/storefront';
import { staffHeaders } from './staff-pass';
import { publicStoreId } from './public-config';
import { redirectLocation } from './redirect-location';

/**
 * Query-keeping redirects for missing product and blog addresses, run from
 * middleware. Those pages are cached (ISR), so their own redirect cannot see
 * the request's query string. Every other redirect, and every redirect of an
 * address without a query, is left to redirectOrNotFound.
 */

const DETAIL_PATH = /^\/(products|blog)\/([^/]+)$/;
const MANIFEST_TTL_MS = 60_000;

interface Target {
  toLocation: string;
  statusCode: number;
}

let manifest: { targets: Map<string, Target>; expires: number } | undefined;

function createClient(cookies: string | null) {
  const publishableKey = process.env.NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY;
  if (!publishableKey) return null;
  return createStorefrontClient({
    publishableKey,
    onRequest: (config) => ({
      ...config,
      headers: { ...config.headers, ...staffHeaders(cookies) },
    }),
    storeId: publicStoreId,
    baseUrl: process.env.NEXT_PUBLIC_CORE_API_URL,
    timeout: 2000,
    retry: { enabled: false },
  });
}

type Client = NonNullable<ReturnType<typeof createClient>>;

/** Active redirects that keep the query, keyed by lowercased source path. */
async function queryRedirects(client: Client): Promise<Map<string, Target>> {
  if (manifest && manifest.expires > Date.now()) return manifest.targets;
  const { redirects } = await client.storefront.redirects.getManifest();
  const targets = new Map(
    redirects
      .filter((entry) => entry.preserveQuery)
      .map((entry) => [entry.fromPath.toLowerCase(), entry]),
  );
  manifest = { targets, expires: Date.now() + MANIFEST_TTL_MS };
  return targets;
}

/** A redirect applies only to an address with no page of its own. */
async function pageExists(client: Client, section: string, slug: string): Promise<boolean> {
  try {
    if (section === 'blog') await client.cms.public.getContent('blog', slug);
    else await client.products.getBySlug(slug);
    return true;
  } catch (error) {
    if (error instanceof NotFoundError) return false;
    throw error;
  }
}

export async function redirectKeepingQuery(request: NextRequest): Promise<NextResponse | null> {
  const url = new URL(request.url);
  const detail = DETAIL_PATH.exec(url.pathname);
  const query = url.search
    .slice(1)
    .split('&')
    .filter((part) => part && !part.startsWith('_rsc='))
    .join('&');
  if (!detail || !query) return null;

  try {
    const client = createClient(request.headers.get('cookie'));
    if (!client) return null;
    const target = (await queryRedirects(client)).get(url.pathname.toLowerCase());
    // A redirect never applies to its own target path.
    if (!target || target.toLocation.split('?')[0] === url.pathname) return null;
    if (await pageExists(client, detail[1], decodeURIComponent(detail[2]))) return null;
    return NextResponse.redirect(
      new URL(redirectLocation(target.toLocation, query), url),
      target.statusCode === 301 ? 308 : 307,
    );
  } catch {
    console.error('[storefront] redirect lookup failed');
    return null;
  }
}
