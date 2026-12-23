import { normalizeCountryCode } from '@/lib/geo-country';
import type { StorefrontMarketOption } from '@/lib/market-types';

/** The shopper's market hint as the browser holds it (region picker or geo/locale). */
export interface ShopperMarketHint {
  marketId: string | null;
  countryCode: string | null;
}

export interface ResolvedIntentMarket {
  marketId: string;
  currency: string;
  country?: string;
}

/**
 * Pick the market a cart intent runs in, the same way cart create resolves it:
 * an enabled picker market, else the enabled market serving the country, else
 * the store default market. Null when the store has no usable market; the
 * caller refuses before any write. The link never supplies market or currency.
 */
export function resolveIntentMarket(
  markets: readonly StorefrontMarketOption[],
  hint: ShopperMarketHint,
  geoCountry: string | null
): ResolvedIntentMarket | null {
  const country = normalizeCountryCode(hint.countryCode) ?? normalizeCountryCode(geoCountry);
  const picked = hint.marketId ? markets.find((m) => m.id === hint.marketId) : undefined;
  const market =
    picked ??
    (country ? markets.find((m) => m.countries.includes(country)) : undefined) ??
    markets.find((m) => m.isStoreDefault);
  if (!market) return null;
  return {
    marketId: market.id,
    currency: market.defaultCurrency,
    ...(country ? { country } : {}),
  };
}
