import 'server-only';

import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { redirectLocation } from './redirect-location';
import { sdk } from './sdk';

/**
 * Last step before a 404: a redirect set in admin for this path. A saved 301 is
 * sent as a permanent redirect (308) and a saved 302 as a temporary one (307).
 * A failed lookup gives the normal 404 page.
 */
export async function redirectOrNotFound(path: string, query = ''): Promise<never> {
  let hit;
  try {
    hit = await sdk.storefront.redirects.resolve(path);
  } catch (error) {
    console.error(`[storefront] redirect resolve failed for ${path}:`, error);
  }
  if (hit?.matched && hit.toLocation) {
    const location = redirectLocation(hit.toLocation, hit.preserveQuery ? query : '');
    if (hit.statusCode === 301) permanentRedirect(location);
    redirect(location);
  }
  notFound();
}
