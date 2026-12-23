import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from './middleware';
import { CART_INTENT_TARGET_HEADER } from '@/lib/cart-intent/target';

function forwarded(response: Response, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

describe('middleware cart deep link', () => {
  it('[CDL-02] forwards the raw path and query to the confirmation page and marks it noindex', () => {
    const raw = '/cart/add?items=a%3A1,b:2&discount=SAVE%2B20&utm_source=x';
    const response = middleware(new NextRequest(`https://shop.example${raw}`));

    expect(forwarded(response, CART_INTENT_TARGET_HEADER)).toBe(raw);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('[CDL-02] drops an inbound target header on every other route', () => {
    const response = middleware(
      new NextRequest('https://shop.example/products', {
        headers: { [CART_INTENT_TARGET_HEADER]: '/cart/add?items=forged:1' },
      })
    );

    expect(forwarded(response, CART_INTENT_TARGET_HEADER)).toBeNull();
  });
});

describe('middleware block preview status', () => {
  it('[CBLK-14] passes the status route through with no frame header or geo cookie', () => {
    const response = middleware(
      new NextRequest('https://shop.example/aimee/block-preview/v1/status', {
        headers: { 'x-vercel-ip-country': 'US' },
      })
    );

    expect(response.headers.get('X-Frame-Options')).toBeNull();
    expect(response.headers.get('Content-Security-Policy')).toBeNull();
    expect(response.cookies.getAll()).toEqual([]);
  });
});
