'use server';

import {
  AuthenticationError,
  NotFoundError,
  createStorefrontClient,
} from '@aimee.shop/sdk/storefront';
import type { AddCartItemDto, Cart } from '@aimee.shop/sdk';
import { config } from '@/lib/config';
import { getCustomerSessionWithToken } from '@/lib/customer-session';

/**
 * - signed_out: no valid customer session; the account cart is not readable.
 * - not_found: the cart is gone or not this shopper's.
 * - failed: a refusal or error the caller reports as a failed write.
 */
export type CustomerCartResult =
  | { ok: true; cart: Cart }
  | { ok: false; reason: 'signed_out' | 'not_found' | 'failed' };

type CustomerCartOperation = (
  carts: ReturnType<ReturnType<typeof createStorefrontClient>['carts']['withCustomer']>
) => Promise<Cart>;

/**
 * Account-owned carts need the shopper's bearer, which lives in an httpOnly
 * cookie, so the browser cart store reaches them through these actions. Guest
 * carts stay on the browser publishable-key client.
 */
async function withCustomerCarts(operation: CustomerCartOperation): Promise<CustomerCartResult> {
  if (!config.publishableKey || !config.storeId) return { ok: false, reason: 'failed' };
  const session = await getCustomerSessionWithToken();
  if (!session) return { ok: false, reason: 'signed_out' };
  const carts = createStorefrontClient({
    publishableKey: config.publishableKey,
    storeId: config.storeId,
    baseUrl: config.coreApiUrl,
  }).carts.withCustomer(session.accessToken);
  try {
    return { ok: true, cart: await operation(carts) };
  } catch (error) {
    if (error instanceof NotFoundError) return { ok: false, reason: 'not_found' };
    if (error instanceof AuthenticationError) return { ok: false, reason: 'signed_out' };
    console.error('[cart] customer cart request failed', error);
    return { ok: false, reason: 'failed' };
  }
}

export async function getCustomerCart(cartId: string): Promise<CustomerCartResult> {
  return withCustomerCarts((carts) => carts.get(cartId));
}

export async function addCustomerCartItem(
  cartId: string,
  item: AddCartItemDto
): Promise<CustomerCartResult> {
  return withCustomerCarts((carts) => carts.addItem(cartId, item));
}

export async function updateCustomerCartItem(
  cartId: string,
  itemId: string,
  quantity: number
): Promise<CustomerCartResult> {
  return withCustomerCarts((carts) => carts.updateItem(cartId, itemId, { quantity }));
}

export async function removeCustomerCartItem(
  cartId: string,
  itemId: string
): Promise<CustomerCartResult> {
  return withCustomerCarts((carts) => carts.removeItem(cartId, itemId));
}
