import 'server-only';

import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import type { MergedSettings, ThemeSettings } from '@aimee.shop/sdk';
import { sdk } from './sdk';
import { config } from './config';
import {
  resolveTheme,
  type StorefrontTheme,
} from './theme';
import { readGuestCheckout } from './guest-checkout';

/**
 * Store configuration module (storefront-theming-spec.md section 6).
 *
 * Owns fetching store identity + theme settings from the platform. This file
 * is server-only (via lib/config.ts); pure theme resolution and CSS
 * generation live in lib/theme.ts, which client components may import.
 */

export interface StoreConfig {
  storeName: string;
  theme: ThemeSettings;
  /** When false, guests must sign in before checkout (store setting features.checkout.guestCheckout). */
  guestCheckout: boolean;
  headerSection?: MergedSettings['headerSection'];
}

const FALLBACK_STORE_CONFIG: StoreConfig = {
  storeName: '',
  theme: {},
  guestCheckout: true,
};

class PartialStoreConfigError extends Error {
  constructor(readonly partial: StoreConfig) {
    super('Merged store configuration is temporarily incomplete');
  }
}

/**
 * Load store identity, theme, checkout flags and the published header section.
 * Carry usable partial config out of the persistent cache without writing it.
 */
async function loadStoreConfig(storeId: string): Promise<StoreConfig> {
  const [mergedResult, storeResult] = await Promise.allSettled([
    sdk.stores.configuration.getMerged(storeId),
    sdk.stores.getDefault(),
  ]);

  if (mergedResult.status === 'rejected' && storeResult.status === 'rejected') {
    throw mergedResult.reason;
  }

  const merged = mergedResult.status === 'fulfilled' ? mergedResult.value : undefined;
  const theme = merged?.themeSettings ?? {};
  const guestCheckout = readGuestCheckout(merged?.features);

  // Store name resolution chain per the theming spec:
  // themeSettings.branding.storeName -> store.name -> none
  const storeName =
    theme.branding?.storeName ||
    (storeResult.status === 'fulfilled' ? storeResult.value.name : '');

  const storeConfig = { storeName, theme, guestCheckout };
  if (!merged || merged.headerSectionUnavailable) {
    throw new PartialStoreConfigError(storeConfig);
  }
  return { ...storeConfig, headerSection: merged.headerSection };
}

/**
 * Cross-request cached fetch (Next.js data cache, 300s revalidate per the
 * theming spec). Skipped when config.storeConfigRevalidate is 0 (e2e).
 */
const fetchStoreConfig =
  config.storeConfigRevalidate === 0
    ? loadStoreConfig
    : unstable_cache(loadStoreConfig, ['store-config'], {
        revalidate: config.storeConfigRevalidate,
        tags: ['cms', 'store-config'],
      });

/**
 * Fetch the store's configuration (identity + theme settings).
 *
 * Per-request deduplicated via React cache() on top of the 300s data cache,
 * so generateMetadata and the layout share one lookup. Never throws: the root
 * layout must always render (the error boundary depends on it), so failures
 * fall back to the default config.
 */
export const getStoreConfig = cache(async (): Promise<StoreConfig> => {
  if (!config.storeId) return FALLBACK_STORE_CONFIG;

  try {
    return await fetchStoreConfig(config.storeId);
  } catch (error) {
    // The failed load was not written to the data cache. Keep the route on its
    // existing ISR/webhook path rather than switching to dynamic rendering.
    if (error instanceof PartialStoreConfigError) return error.partial;
    return FALLBACK_STORE_CONFIG;
  }
});

/**
 * Fetch and resolve the storefront theme.
 *
 * Composes getStoreConfig (300s data cache + per-request dedup) with the pure
 * resolution in lib/theme.ts and applies the resolved store name. Never
 * throws; falls back to default theme values when the platform is
 * unreachable or no theme is configured.
 */
export async function getStorefrontTheme(): Promise<StorefrontTheme> {
  const { storeName, theme } = await getStoreConfig();
  const resolved = resolveTheme(theme);
  return {
    ...resolved,
    branding: { ...resolved.branding, storeName },
  };
}
