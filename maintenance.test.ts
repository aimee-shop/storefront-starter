import { expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { StoreUnavailableError } from '@aimee.shop/sdk/storefront';
import { middleware } from './middleware';

vi.mock('@aimee.shop/sdk/storefront', async (original) => ({
  ...(await original<typeof import('@aimee.shop/sdk/storefront')>()),
  createStoreAvailabilityProbe: () => async () => {
    throw new StoreUnavailableError('Back soon', 'STORE_MAINTENANCE');
  },
}));

it('[STAV-58] gates cart, checkout and missing pages before redirects, even with a draft cookie', async () => {
  vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', 'pk_test_store');
  for (const path of ['/cart', '/checkout', '/products/absent?old=1']) {
    const req = new NextRequest('https://shop.example' + path);
    req.cookies.set('__prerender_bypass', 'fake');
    const response = await middleware(req);
    expect(response.status).toBe(503);
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('retry-after')).toBe('300');
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://shop.example/maintenance-view');
  }
  vi.unstubAllEnvs();
});
