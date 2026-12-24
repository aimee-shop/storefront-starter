import type { MetadataRoute } from 'next';
import { buildSitemap } from '@aimee.shop/sdk/storefront';
import { sdk } from '@/lib/sdk';
import { config } from '@/lib/config';

// ISR: catalog/CMS-backed crawl manifest; hourly is plenty for search engines.
export const revalidate = 3600;

// Routes with no CMS entry of their own. /account and /dev/* are left out:
// robots.ts disallows them, and Search Console flags blocked sitemap URLs.
const CODE_PAGES = ['/', '/blog', '/products'];

// CMS "page" entries with a fixed route. The entry lists the route, so a hidden
// or unpublished one is left out. Other page entries are homepage slots.
const CMS_ROUTES = ['about', 'careers', 'contact', 'help', 'privacy', 'returns', 'shipping'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { files, index, failures } = await buildSitemap({
    client: sdk,
    siteUrl: config.siteUrl,
    pages: CODE_PAGES.map((path) => ({ path })),
    productPath: (product) => `/products/${encodeURIComponent(product.slug)}`,
    // Categories are a ?category=<slug> filter on /products.
    categoryPath: (category) => `/products?category=${encodeURIComponent(category.slug)}`,
    cmsPaths: {
      blog: (entry) => `/blog/${encodeURIComponent(entry.slug)}`,
      page: (entry) => (CMS_ROUTES.includes(entry.slug) ? `/${entry.slug}` : null),
    },
    sitemapPath: (id) => `/sitemap/${id}.xml`,
  });

  // A failed source is logged and the rest of the sitemap is still served.
  for (const failure of failures) {
    console.error(`[storefront] sitemap ${failure.source} fetch failed:`, failure.error);
  }
  // Past the 50,000-URL limit the helper splits; this route serves the first file.
  if (index.length > 0) {
    console.error(`[storefront] sitemap split into ${files.length} files; serving the first`);
  }
  return files[0] ?? [];
}
