import { afterEach, describe, expect, it, vi } from 'vitest';

const { incoming, create } = vi.hoisted(() => ({
  incoming: new Headers(),
  create: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => incoming }));
vi.mock('@/lib/config', () => ({ config: { apiKey: 'sk_test_store' } }));
vi.mock('@aimee.shop/sdk', () => ({
  AimeeSDK: class {
    constructor(options: unknown) { create(options); }
  },
}));

import { shopperHeaders, shopperSdk } from './shopper-sdk';

describe('server shopper calls', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    create.mockClear();
    incoming.delete('cookie');
    incoming.delete('x-vercel-forwarded-for');
    incoming.delete('x-forwarded-for');
    incoming.delete('cf-connecting-ip');
  });

  it('[STAV-59] carries the staff credential on server shopper calls', async () => {
    incoming.set('cookie', 'other=1; __Host-aimee-staff=pass');
    expect(await shopperHeaders()).toMatchObject({ 'X-Aimee-Staff-Pass': 'pass' });
    await shopperSdk('account', 'cart');
    const { onRequest } = create.mock.calls[0][0];
    expect(onRequest({ headers: { 'X-Checkout-Token': 'checkout' } }).headers).toMatchObject({
      'X-Aimee-Staff-Pass': 'pass',
      'X-Checkout-Token': 'checkout',
      'x-cart-token': 'cart',
      Authorization: 'Bearer account',
    });
  });

  it('[SFSRV-04] ignores forged Cloudflare and forwarding headers on direct requests', async () => {
    vi.stubEnv('VERCEL', '1');
    incoming.set('x-forwarded-for', '192.0.2.5');
    incoming.set('cf-connecting-ip', '192.0.2.6');
    incoming.set('x-vercel-forwarded-for', '2001:db8::7');
    await shopperSdk();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      apiKey: 'sk_test_store', shopperIp: '2001:db8::7',
    }));
    expect(await shopperHeaders()).toEqual({
      'x-aimee-shopper': '1', 'x-aimee-shopper-ip': '2001:db8::7',
    });
  });

  it.each(['173.245.48.1', '2606:4700::7', '::ffff:104.16.0.8'])(
    '[SFSRV-04] refuses an unverified visitor or shared Cloudflare peer %s',
    async (peer) => {
      vi.stubEnv('VERCEL', '1');
      incoming.set('x-vercel-forwarded-for', peer);
      incoming.set('cf-connecting-ip', '192.0.2.6');
      await shopperSdk();
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ shopperIp: null }));
      expect(await shopperHeaders()).toEqual({ 'x-aimee-shopper': '1' });
    }
  );

  it.each([null, '192.0.2.2, 192.0.2.1', 'invalid', 'fe80::1%eth0'])(
    '[SFSRV-04] keeps shopper scope for a missing or invalid peer %s',
    async (peer) => {
      vi.stubEnv('VERCEL', '1');
      if (peer) incoming.set('x-vercel-forwarded-for', peer);
      incoming.set('cf-connecting-ip', '192.0.2.6');
      await shopperSdk();
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ shopperIp: null }));
      expect(await shopperHeaders()).toEqual({ 'x-aimee-shopper': '1' });
    }
  );
});
