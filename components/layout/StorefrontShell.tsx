import { getHeaderMenu } from '@/lib/header-menu';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AppScriptMounts } from '@/components/apps/AppScriptMounts';
import { toBlocks } from '@/lib/to-blocks';
import { getStoreConfig, getStorefrontTheme } from '@/lib/store-config';
import { getEnabledStoreMarkets } from '@/lib/store-markets';
import { config } from '@/lib/config';
import { getAiDiscoveryJsonLd } from '@/lib/ai-discovery';
import { serializeJsonLd } from '@/lib/json-ld';

/**
 * Shopper-facing page chrome: header (promo, navigation, markets), footer,
 * AI discovery JSON-LD and app scripts. Used by the (storefront) route group
 * layout and the global 404. The block preview route renders without it.
 */
export async function StorefrontShell({ children }: { children: React.ReactNode }) {
  const [theme, markets, jsonLd, { headerSection }, menu] = await Promise.all([
    getStorefrontTheme(),
    getEnabledStoreMarkets(),
    getAiDiscoveryJsonLd(),
    getStoreConfig(),
    getHeaderMenu(),
  ]);
  const promoBlocks = toBlocks(headerSection?.blocks);

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}
      <Header
        menu={menu}
        promo={promoBlocks.length ? { blocks: promoBlocks, storeId: config.storeId } : undefined}
        storeName={theme.branding.storeName}
        logoUrl={theme.branding.logo.url}
        logoAlt={theme.branding.logo.alt}
        markets={markets}
      />
      <main className="flex-1">{children}</main>
      <Footer branding={theme.branding} />
      <AppScriptMounts />
    </>
  );
}
