import 'server-only';

import { unstable_cache } from 'next/cache';
import type { PublicContentEntry } from '@aimee.shop/sdk';
import { config } from './config';
import { sdk } from './sdk';

// Forever until the cache webhook expires tag `cms`. A numeric
// `revalidate` stamps x-nextjs-stale-time and Vercel keeps serving STALE
// HTML after publish.
const cmsEntryCacheOptions = { revalidate: false as const, tags: ['cms'] };

/**
 * Tagged public CMS entry fetch. The cache webhook expires tag `cms`, so
 * every live page body must go through this (or another `cms`-tagged cache).
 * Errors are not stored -- unstable_cache only keeps a resolved value.
 */
export const getCachedPublicContent = unstable_cache(
  async (
    collection: string,
    slug: string,
  ): Promise<PublicContentEntry> => {
    return sdk.cms.public.getContent(collection, slug);
  },
  ['cms-public-entry', config.coreApiUrl ?? '', config.storeId ?? ''],
  cmsEntryCacheOptions,
);
