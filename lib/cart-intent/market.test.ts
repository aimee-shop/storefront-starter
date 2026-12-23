import { describe, expect, it } from 'vitest';
import type { StorefrontMarketOption } from '@/lib/market-types';
import { resolveIntentMarket } from './market';

const us: StorefrontMarketOption = {
  id: 'm-us',
  name: 'US',
  code: 'US',
  defaultCurrency: 'USD',
  countries: ['US'],
  isStoreDefault: true,
};
const eu: StorefrontMarketOption = {
  id: 'm-eu',
  name: 'EU',
  code: 'EU',
  defaultCurrency: 'EUR',
  countries: ['DE', 'FR'],
  isStoreDefault: false,
};

describe('resolveIntentMarket', () => {
  it('[CDL-03] uses the picker market, then the country market, then the store default', () => {
    expect(resolveIntentMarket([us, eu], { marketId: 'm-eu', countryCode: 'US' }, null)).toEqual({
      marketId: 'm-eu',
      currency: 'EUR',
      country: 'US',
    });
    expect(resolveIntentMarket([us, eu], { marketId: null, countryCode: null }, 'de')).toMatchObject({
      marketId: 'm-eu',
      currency: 'EUR',
    });
    expect(resolveIntentMarket([us, eu], { marketId: 'gone', countryCode: 'JP' }, null)).toMatchObject({
      marketId: 'm-us',
      currency: 'USD',
    });
  });

  it('[CDL-03] returns null when the store has no usable market', () => {
    expect(resolveIntentMarket([eu], { marketId: null, countryCode: 'JP' }, null)).toBeNull();
  });
});
