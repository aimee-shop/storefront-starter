import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import { BlockRenderer, ThemeStyle } from '@aimee.shop/blocks';
import { createStorefrontClient } from '@aimee.shop/sdk/storefront';
import { customBlockComponents } from '@/components/blocks/custom-blocks';
import { storeUnavailableResponse } from '@/lib/store-availability';
import { publicStoreId } from '@/lib/public-config';
import { toBlocks } from '@/lib/to-blocks';
import { useShopperCountry } from '@/lib/use-shopper-country';
import { resolveTheme } from '@/lib/theme';

async function loadPage(publishableKey: string) {
  const client = createStorefrontClient({
    publishableKey,
    timeout: 2000,
    retry: { enabled: false },
    storeId: publicStoreId,
    baseUrl: process.env.NEXT_PUBLIC_CORE_API_URL,
  });
  return client.stores.getMaintenancePage();
}

type Page = Awaited<ReturnType<typeof loadPage>>;

// A dedicated document keeps the storefront layout, navigation and cart out of
// the response. Middleware rewrites internally, preserving the original URL.
export const getServerSideProps: GetServerSideProps<{ page: Page | null }> = async ({ req, res }) => {
  const message = req.headers['x-maintenance-message'];
  if (typeof message !== 'string') return { notFound: true };
  res.statusCode = 503;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Retry-After', '300');
  const key = process.env.NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY;
  const page = key ? await loadPage(key).catch(() => null) : null;
  if (!page?.entry?.blocks?.length) {
    const plain = storeUnavailableResponse({ kind: 'maintenance', message: decodeURIComponent(message) });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(await plain.text());
    return { props: { page: null } };
  }
  return { props: { page } };
};

export default function MaintenanceView({ page }: { page: Page | null }) {
  const country = useShopperCountry();
  if (!page) return null;
  const { entry, stylesheet, themeSettings } = page;
  const theme = resolveTheme(themeSettings);
  return (
    <>
      <Head>
        <title>{entry.title}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {stylesheet?.url?.startsWith('https://') && <link rel="stylesheet" href={stylesheet.url} />}
      </Head>
      <ThemeStyle theme={themeSettings} />
      {theme.cssOverrides && <style>{theme.cssOverrides}</style>}
      <main>
        <BlockRenderer
          blocks={toBlocks(entry.blocks)}
          components={customBlockComponents}
          country={country}
          source={{ kind: 'entry', entryId: entry.id, collection: 'page', slug: 'maintenance' }}
        />
      </main>
    </>
  );
}
