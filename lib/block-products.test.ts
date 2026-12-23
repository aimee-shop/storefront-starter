import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '@aimee.shop/blocks';
import { fetchBlockProducts } from './block-products';

const { getByIds, get, store } = vi.hoisted(() => ({
  getByIds: vi.fn(),
  get: vi.fn(),
  store: { publicStoreId: 'north' },
}));
vi.mock('./sdk', () => ({ sdk: { products: { getByIds, get } } }));
vi.mock('./public-config', () => store);

function id(i: number) {
  return `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
}

function card(productId: string, sortOrder = 0): Block {
  return { id: `card-${sortOrder}`, type: 'product_card', sortOrder, content: { productId } };
}

function product(productId: string) {
  return {
    id: productId, storeId: store.publicStoreId, isEnabled: true,
    slug: productId, name: `Product ${productId}`,
    priceRange: { min: '1200', max: '1200', currency: 'EUR' },
    primaryImage: { url: '/product.jpg', altText: 'Front' },
  };
}

beforeEach(() => {
  store.publicStoreId = 'north';
  getByIds.mockReset().mockImplementation(async (ids: string[]) => ({ data: ids.map(product) }));
});

describe('fetchBlockProducts', () => {
  it('[STLOAD-14] resolves nested cards and grids once in first-seen order', async () => {
    const blocks: Block[] = [
      {
        id: 'cols', type: 'columns', sortOrder: 0,
        content: { columns: [{ width: 'auto', blocks: [card(id(2))] }] },
      },
      {
        id: 'grid', type: 'product_grid', sortOrder: 1,
        content: { productIds: [id(2), id(1), id(2)] },
      },
      card('invalid', 2),
    ];
    const products = await fetchBlockProducts(blocks);
    expect(getByIds).toHaveBeenCalledExactlyOnceWith([id(2), id(1)], {
      include: ['priceRange', 'primaryImage'],
    });
    expect(products?.[id(2)]).toMatchObject({
      price: 12, currency: 'EUR', images: [{ url: '/product.jpg', alt: 'Front' }],
    });
  });

  it.each([0, 1, 50, 51, 151])('[STLOAD-15] bounds calls for %i distinct products', async (count) => {
    const ids = Array.from({ length: count }, (_, i) => id(i));
    const blocks = ids.map(card);
    // Repeats prove deduplication. Blocks refuses a tree of more than 200 nodes.
    const result = await fetchBlockProducts([...blocks, ...blocks.slice(0, 49)]);
    expect(getByIds).toHaveBeenCalledTimes(Math.ceil(count / 50));
    expect(getByIds.mock.calls.flatMap(([batch]) => batch)).toEqual(ids);
    expect(getByIds.mock.calls.every(([batch]) => batch.length <= 50)).toBe(true);
    expect(Object.keys(result ?? {})).toEqual(ids);
    expect(get).not.toHaveBeenCalled();
  });

  it('[STLOAD-15] waits for each batch and retains both sides of a failed batch', async () => {
    let active = 0;
    let peak = 0;
    getByIds.mockImplementation(async (ids: string[]) => {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      if (ids[0] === id(50)) throw new Error('unavailable');
      return { data: ids.map(product) };
    });
    const result = await fetchBlockProducts(Array.from({ length: 101 }, (_, i) => card(id(i), i)));
    expect(peak).toBe(1);
    expect(getByIds).toHaveBeenCalledTimes(3);
    expect(get).not.toHaveBeenCalled();
    expect(Object.keys(result ?? {})).toHaveLength(51);
    expect(result?.[id(49)]).toBeDefined();
    expect(result?.[id(50)]).toBeUndefined();
    expect(result?.[id(100)]).toBeDefined();
  });

  it('[STLOAD-15] isolates stores, region, visibility and currency without probing missing IDs', async () => {
    const blocks = [1, 2, 3, 4, 5, 6].map((i) => card(id(i), i));
    getByIds.mockResolvedValueOnce({ data: [
      { ...product(id(1)), priceRange: { min: '1234', max: '1234', currency: 'KWD' } },
      { ...product(id(2)), isEnabled: false },
      { ...product(id(3)), geoRestricted: true },
      { ...product(id(4)), storeId: 'south' },
      { ...product(id(5)), isUnlisted: true },
      product(id(7)),
    ] });
    const context = { marketId: 'primary', currencyCode: 'KWD', country: 'KW', state: 'HA' };
    const north = await fetchBlockProducts(blocks, context);
    expect(getByIds).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining(context));
    expect(Object.keys(north ?? {})).toEqual([id(1)]);
    expect(north?.[id(1)]?.price).toBe(1.234);
    store.publicStoreId = 'south';
    getByIds.mockResolvedValueOnce({ data: [
      { ...product(id(1)), priceRange: { min: '500', max: '500', currency: 'JPY' } },
      { ...product(id(4)), priceRange: null, primaryImage: null },
    ] });
    const south = await fetchBlockProducts(blocks);
    expect(south?.[id(1)]?.price).toBe(500);
    expect(south?.[id(4)]?.price).toBeUndefined();
    expect(north?.[id(1)]?.price).toBe(1.234);
    expect(getByIds).toHaveBeenCalledTimes(2);
    expect(get).not.toHaveBeenCalled();
  });
});
