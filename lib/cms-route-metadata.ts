import 'server-only';

import type { Metadata } from 'next';
import { getCachedPublicContent } from './cms-content';
import { cmsSeoMetadata } from './seo-metadata';

/** Head of a fixed route that renders one CMS entry, over the route's own head. */
export async function cmsRouteMetadata(
  collection: string,
  slug: string,
  path: string,
  base: Metadata = {},
): Promise<Metadata> {
  let seo;
  try {
    seo = (await getCachedPublicContent(collection, slug)).seo;
  } catch {
    // Missing entry or outage: the route's own head.
  }
  return { ...base, ...cmsSeoMetadata(seo, path) };
}
