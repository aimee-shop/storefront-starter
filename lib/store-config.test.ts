import type { MergedSettings } from '@aimee.shop/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoreConfig, getStorefrontTheme, type StoreConfig } from './store-config';

const { getMerged, getDefault, getContent, cachedConfig, cacheOptions } = vi.hoisted(() => ({
  getMerged: vi.fn<(storeId: string) => Promise<Partial<MergedSettings>>>(),
  getDefault: vi.fn<() => Promise<{ name: string }>>(),
  getContent: vi.fn(),
  cachedConfig: new Map<string, StoreConfig>(),
  cacheOptions: [] as Array<[string[], unknown]>,
}));

vi.mock('server-only', () => ({}));
vi.mock('./config', () => ({ config: { storeId: 'store-1', storeConfigRevalidate: 300 } }));
vi.mock('./sdk', () => ({
  sdk: { stores: { configuration: { getMerged }, getDefault }, cms: { public: { getContent } } },
}));
vi.mock('next/cache', () => ({
  unstable_cache: (
    read: (storeId: string) => Promise<StoreConfig>,
    keys: string[],
    options: unknown,
  ) => {
    cacheOptions.push([keys, options]);
    return async (storeId: string) => {
      const key = JSON.stringify([...keys, storeId]);
      const cached = cachedConfig.get(key);
      if (cached) return cached;
      const value = await read(storeId);
      cachedConfig.set(key, value);
      return value;
    };
  },
}));

const published: MergedSettings['headerSection'] = {
  id: 'section-1',
  blocks: [
    { id: 'offer-b', type: 'promo_banner', sortOrder: 0, content: { text: 'First offer' } },
    { id: 'offer-a', type: 'promo_banner', sortOrder: 1, content: { text: 'Second offer' } },
  ],
};

describe('merged store config', () => {
  beforeEach(() => {
    cachedConfig.clear();
    getMerged.mockReset();
    getDefault.mockReset().mockResolvedValue({ name: 'Store' });
  });

  it('[PBAR-01] keeps a cold and warm unassigned config usable without querying CMS', async () => {
    getMerged.mockResolvedValue({});

    expect(await getStoreConfig()).toMatchObject({ storeName: 'Store', headerSection: undefined });
    expect((await getStorefrontTheme()).branding.storeName).toBe('Store');
    expect(getMerged.mock.calls).toEqual([['store-1']]);
    expect(getContent).not.toHaveBeenCalled();
  });

  it('[PBAR-03] preserves published block IDs and order on the existing tagged cache path', async () => {
    getMerged.mockResolvedValueOnce({}).mockResolvedValueOnce({ headerSection: published }).mockResolvedValueOnce({});
    // This is the CMS tag the signed revalidation endpoint already expires.
    // The cache mock discards these entries when simulating that invalidation.
    const registration = cacheOptions[0];
    expect(registration).toEqual([['store-config'], { revalidate: 300, tags: ['cms', 'store-config'] }]);

    expect((await getStoreConfig()).headerSection).toBeUndefined();
    cachedConfig.clear();
    expect((await getStoreConfig()).headerSection).toEqual(published);
    expect((await getStoreConfig()).headerSection).toEqual(published);
    expect(getMerged).toHaveBeenCalledTimes(2);
    cachedConfig.clear();
    expect((await getStoreConfig()).headerSection).toBeUndefined();
    expect(getMerged).toHaveBeenCalledTimes(3);
    expect(getContent).not.toHaveBeenCalled();
  });

  it('[PBAR-03] uses the remaining config on a projection outage without storing the partial response', async () => {
    getMerged.mockResolvedValueOnce({
      headerSectionUnavailable: true,
      themeSettings: { branding: { storeName: 'Branded Store' } },
      features: { checkout: { guestCheckout: false } },
    }).mockResolvedValueOnce({ headerSection: published });

    expect(await getStoreConfig()).toMatchObject({ storeName: 'Branded Store', guestCheckout: false });
    expect(cachedConfig.size).toBe(0);
    expect((await getStoreConfig()).headerSection).toEqual(published);
    expect(getMerged).toHaveBeenCalledTimes(2);
    expect(getContent).not.toHaveBeenCalled();
  });
});
