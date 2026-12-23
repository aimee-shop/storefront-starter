import type { Cart } from '@aimee.shop/sdk';
import type { CartIntentResult } from '@aimee.shop/sdk/storefront';
import type { CartIntentResponse } from '@/lib/cart-intent/types';

export const CART_ID = '44444444-4444-4444-8444-444444444444';
export const VARIANT_A = '66666666-6666-4666-8666-666666666666';
export const VARIANT_B = '77777777-7777-4777-8777-777777777777';
export const PRODUCT_ID = '99999999-9999-4999-8999-999999999999';

export function makeIntentCart(overrides: Partial<Cart> = {}): Cart {
  return {
    id: CART_ID,
    tenantId: 'tenant',
    storeId: 'store',
    status: 'active',
    items: [],
    itemsCount: 0,
    discountsApplied: [],
    subtotal: '0',
    discountTotal: '0',
    taxTotal: '0',
    shippingTotal: '0',
    total: '0',
    currency: 'USD',
    marketId: 'market',
    locale: 'en-US',
    lastActivityAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function ran(result: CartIntentResult): CartIntentResponse {
  return { kind: 'ran', result };
}
