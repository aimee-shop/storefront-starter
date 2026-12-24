import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { redirectKeepingQuery } from './redirect-keeping-query';

const getBySlug = vi.hoisted(() => vi.fn());
vi.mock('@aimee.shop/sdk/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@aimee.shop/sdk/storefront')>()),
  createStorefrontClient: () => ({
    products: { getBySlug },
    storefront: {
      redirects: {
        getManifest: async () => ({
          revision: '1',
          redirects: [
            { fromPath: '/products/Old', toLocation: '/products/new', statusCode: 302, preserveQuery: true },
          ],
        }),
      },
    },
  }),
}));

describe('redirectKeepingQuery', () => {
  it('[STSEO-03] keeps the query for a missing product and leaves a live page alone', async () => {
    vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', 'pk_test_x');
    const request = new NextRequest('https://shop.example/products/old?utm=x');

    getBySlug.mockResolvedValueOnce({});
    expect(await redirectKeepingQuery(request)).toBeNull();

    const { NotFoundError } = await import('@aimee.shop/sdk/storefront');
    getBySlug.mockRejectedValueOnce(new NotFoundError('gone'));
    const response = await redirectKeepingQuery(request);
    expect(response?.status).toBe(307);
    expect(response?.headers.get('location')).toBe('https://shop.example/products/new?utm=x');
  });
});
