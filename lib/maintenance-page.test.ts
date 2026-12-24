// @vitest-environment node
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MaintenanceView, { getServerSideProps } from '../pages/maintenance-view';
import { afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { StoreUnavailableError } from '@aimee.shop/sdk/storefront';
import { availabilityResponse } from './store-availability';


const { readPage } = vi.hoisted(() => ({ readPage: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());

vi.mock('@aimee.shop/sdk/storefront', async (original) => ({
  ...(await original<typeof import('@aimee.shop/sdk/storefront')>()),
  createStorefrontClient: () => ({ stores: { getMaintenancePage: readPage } }),
  createStoreAvailabilityProbe: () => async () => {
    throw new StoreUnavailableError('Back <later>', 'STORE_MAINTENANCE');
  },
}));

it('[STAV-56] preserves the address and supplies an escaped plain page if content is missing', async () => {
  vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', 'pk_test_store');
  const response = await availabilityResponse(new NextRequest('https://shop.example/cart'));
  expect(response?.headers.get('x-middleware-rewrite')).toBe('https://shop.example/maintenance-view');
  expect(response?.headers.get('location')).toBeNull();
  expect(response?.headers.get('retry-after')).toBe('300');
  expect(response?.headers.get('cache-control')).toBe('no-store');
  readPage.mockRejectedValueOnce(new Error('No entry'));
  const context = pageContext();
  const end = vi.spyOn(context.res, 'end');
  await getServerSideProps(context);
  expect(context.res.statusCode).toBe(503);
  expect(end.mock.calls[0][0]).toContain('Back &lt;later&gt;');
});

function pageContext() {
  const req = Object.assign(new IncomingMessage(new Socket()), { cookies: {} });
  req.headers['x-maintenance-message'] = encodeURIComponent('Back <later>');
  return { req, res: new ServerResponse(req), query: {}, resolvedUrl: '/cart' };
}

it('[STAV-56] renders a published heading without the storefront layout', async () => {
  vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', 'pk_test_store');
  readPage.mockResolvedValueOnce({
    entry: {
      id: 'page', title: 'Maintenance',
      blocks: [{ type: 'heading', sortOrder: 0, content: { text: 'Back on Monday', level: 1 } }],
    },
    themeSettings: {}, stylesheet: null,
  });
  const context = pageContext();
  const result = await getServerSideProps(context);
  expect(context.res.statusCode).toBe(503);
  expect(context.res.getHeader('Cache-Control')).toBe('no-store');
  expect(context.res.getHeader('Retry-After')).toBe('300');
  if (!('props' in result)) throw new Error('Missing maintenance page');
  const html = renderToStaticMarkup(createElement(MaintenanceView, await result.props));
  expect(html).toContain('Back on Monday');
  expect(html).not.toMatch(/<(header|nav|footer)\b/);
});
