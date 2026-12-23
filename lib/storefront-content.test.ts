import type { PublicNavNode } from '@aimee.shop/sdk';
import { beforeEach, expect, it, vi } from 'vitest';
import { headerLinks } from './navigation';

const { cache, config, getNavigationByPlacement, getMerged, getContent } = vi.hoisted(() => ({
  cache: new Map<string, unknown>(),
  config: { storeId: 'north', coreApiUrl: 'https://api.example.test', storeConfigRevalidate: 300 },
  getNavigationByPlacement: vi.fn(),
  getMerged: vi.fn(),
  getContent: vi.fn(),
}));

vi.mock('./config', () => ({ config }));
vi.mock('./sdk', () => ({
  sdk: {
    cms: { public: { getNavigationByPlacement, getContent } },
    stores: { configuration: { getMerged }, getDefault: async () => ({ name: config.storeId }) },
  },
}));
vi.mock('next/cache', () => ({
  unstable_cache: (read: (...args: string[]) => Promise<unknown>, parts: string[], options: { tags: string[] }) => {
    expect(options.tags).toContain('cms');
    return async (...args: string[]) => {
      const key = JSON.stringify([parts, args]);
      if (!cache.has(key)) cache.set(key, await read(...args));
      return cache.get(key);
    };
  },
}));

function node(label: string, fields: Partial<PublicNavNode> = {}): PublicNavNode {
  return {
    label, children: [], countries: [], badge: null, icon: null, opensInNewTab: false,
    target: { type: 'internal_path', path: '/about' }, ...fields,
  };
}

beforeEach(() => {
  cache.clear();
  config.storeId = 'north';
  vi.resetModules();
});

async function storefront(storeId: string) {
  // Recreate the server module for each install, sharing a simulated persistent cache.
  vi.resetModules();
  config.storeId = storeId;
  const { getHeaderMenu } = await import('./header-menu');
  const { getCachedPublicContent } = await import('./cms-content');
  const { getStorefrontTheme } = await import('./store-config');
  return {
    menu: await getHeaderMenu(),
    entry: await getCachedPublicContent('page', 'homepage'),
    theme: await getStorefrontTheme(),
  };
}

it('[STLOAD-15] isolates warm menus, entries and theme defaults between two stores', async () => {
  getNavigationByPlacement.mockImplementation(async () => ({ items: [node(config.storeId)] }));
  getContent.mockImplementation(async () => ({ title: config.storeId, blocks: [] }));
  getMerged.mockResolvedValueOnce({ themeSettings: {
    colors: { headerBackground: '#fff' }, layout: { maxWidth: '62rem' },
    branding: { storeName: 'North shop', tagline: 'Northern goods' },
  } }).mockResolvedValueOnce({});
  const north = await storefront('north');
  const south = await storefront('south');
  expect(north.theme.cssOverrides).toContain('--max-width: 62rem');
  expect(north.theme.cssOverrides).toContain('--header-foreground: #000');
  expect(north.theme.branding.storeName).toBe('North shop');
  expect(south.theme.cssOverrides).toBe('');
  expect(south.theme.branding).toMatchObject({ storeName: 'south', tagline: '' });
  expect(south.menu[0].label).toBe('south');
  expect(south.entry.title).toBe('south');
  expect(north.menu[0].label).toBe('north');
  expect(north.entry.title).toBe('north');
  expect(await storefront('north')).toEqual(north);
  expect(getNavigationByPlacement).toHaveBeenCalledTimes(2);
  expect(getNavigationByPlacement).toHaveBeenCalledWith('header');
  expect(getContent).toHaveBeenCalledTimes(2);
  expect(getMerged).toHaveBeenCalledTimes(2);
});

it('[STLOAD-14] recovers after a menu outage and keeps unconfigured navigation usable', async () => {
  getNavigationByPlacement.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ items: [node('Live')] });
  const { getHeaderMenu } = await import('./header-menu');
  expect(headerLinks(await getHeaderMenu())[0].href).toBe('/products');
  expect(headerLinks(await getHeaderMenu())[0].label).toBe('Live');
  config.storeId = '';
  expect(await getHeaderMenu()).toEqual([]);
  expect(getNavigationByPlacement).toHaveBeenCalledTimes(2);
});

it('[STLOAD-15] hides restricted subtrees, rejects unsafe URLs and respects menu order', () => {
  const items = [
    node('Country', { countries: ['CA'], children: [
      node('Category', { target: { type: 'category', slug: 'a&b' } }),
    ] }),
    node('Bad', { target: { type: 'external_url', url: 'javascript:alert(1)' } }),
    node('Bad path', { target: { type: 'internal_path', path: '//other.example' } }),
    node('Product', { target: { type: 'product', slug: 'item' } }),
    node('Help', { target: { type: 'external_url', url: 'https://help.example' }, opensInNewTab: true }),
  ];
  expect(headerLinks(items, 'CA').map((item) => item.href)).toEqual([
    '/about', '/products?category=a%26b', '/products/item', 'https://help.example',
  ]);
  expect(headerLinks(items, 'US').map((item) => item.label)).toEqual(['Product', 'Help']);
  expect(headerLinks(items)[1].opensInNewTab).toBe(true);
  expect(headerLinks([items[0]])).toEqual([]);
});
