import type { Metadata } from 'next';
import type { PublicContentEntry } from '@aimee.shop/sdk';
import { isSandboxNoindex } from './robots-policy';

/**
 * Robots tag for a record marked "Hide from search engines", to spread into a
 * page's Metadata. Empty when the flag is off, so the page inherits the root
 * layout's tag. A page-level robots replaces the layout's, so a sandbox keeps
 * its nofollow here.
 */
export function noindexMetadata(isNoindex: boolean | undefined): Pick<Metadata, 'robots'> {
  if (!isNoindex) return {};
  return {
    robots: isSandboxNoindex() ? { index: false, follow: false } : { index: false },
  };
}

/**
 * Canonical and robots of a page rendered from a CMS entry: the entry's
 * canonical URL when admin sets one, otherwise the page's own path.
 */
export function cmsSeoMetadata(
  seo: PublicContentEntry['seo'] | undefined,
  path: string,
): Metadata {
  return {
    alternates: { canonical: seo?.canonicalUrl || path },
    ...noindexMetadata(seo?.isNoindex),
  };
}
