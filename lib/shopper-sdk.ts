import 'server-only';
import { staffHeaders } from './staff-pass';

import { BlockList, isIP } from 'node:net';
import { headers } from 'next/headers';
import { AimeeSDK } from '@aimee.shop/sdk';
import { config } from '@/lib/config';

// https://www.cloudflare.com/ips/ (2026-12-23). Shared egress cannot
// authenticate a zone. Workers can choose CF-Connecting-IP on direct origins.
const cloudflare = new BlockList();
for (const [network, prefix] of [
  ['173.245.48.0', 20],
  ['103.21.244.0', 22],
  ['103.22.200.0', 22],
  ['103.31.4.0', 22],
  ['141.101.64.0', 18],
  ['108.162.192.0', 18],
  ['190.93.240.0', 20],
  ['188.114.96.0', 20],
  ['197.234.240.0', 22],
  ['198.41.128.0', 17],
  ['162.158.0.0', 15],
  ['104.16.0.0', 13],
  ['104.24.0.0', 14],
  ['172.64.0.0', 13],
  ['131.0.72.0', 22],
  ['2400:cb00::', 32],
  ['2606:4700::', 32],
  ['2803:f800::', 32],
  ['2405:b500::', 32],
  ['2405:8100::', 32],
  ['2a06:98c0::', 29],
  ['2c0f:f248::', 32],
] as const) {
  cloudflare.addSubnet(network, prefix, network.includes(':') ? 'ipv6' : 'ipv4');
}

async function shopperIp(): Promise<string | null> {
  if (process.env.VERCEL !== '1') return null;
  const peer = (await headers()).get('x-vercel-forwarded-for')?.trim();
  if (!peer || peer.includes('%')) return null;
  const version = isIP(peer);
  if (!version || cloudflare.check(peer, version === 6 ? 'ipv6' : 'ipv4')) return null;
  return peer;
}

// Saved-card requests use the HTTP API directly.
export async function shopperHeaders(): Promise<Record<string, string>> {
  const address = await shopperIp();
  return {
    'x-aimee-shopper': '1',
    ...staffHeaders((await headers()).get('cookie')),
    ...(address ? { 'x-aimee-shopper-ip': address } : {}),
  };
}

/** Per request, so a checkout token cannot carry over to another shopper. */
export async function shopperSdk(accessToken?: string | null, cartToken?: string | null) {
  if (!config.apiKey?.startsWith('sk_')) throw new Error('A store secret key is required');
  const staff = staffHeaders((await headers()).get('cookie'));
  return new AimeeSDK({
    apiKey: config.apiKey,
    coreApiUrl: config.coreApiUrl,
    storeId: config.storeId,
    shopperIp: await shopperIp(),
    onRequest(request) {
      const scoped = request;
      if (!accessToken && !cartToken && !Object.keys(staff).length) return scoped;
      return {
        ...scoped,
        headers: {
          ...scoped.headers,
          ...staff,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...(cartToken ? { 'x-cart-token': cartToken } : {}),
        },
      };
    },
  });
}
