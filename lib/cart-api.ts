import { NotFoundError } from '@aimee.shop/sdk/storefront';
import type { AddCartItemDto, Cart } from '@aimee.shop/sdk';
import { getStorefront } from '@/lib/storefront-client';
import {
  addCustomerCartItem,
  getCustomerCart,
  removeCustomerCartItem,
  updateCustomerCartItem,
  type CustomerCartResult,
} from '@/app/(storefront)/cart/customer-cart-actions';

export type CartOwner = 'guest' | 'customer';

/** The account cart is no longer readable: the shopper signed out. */
export class CartSessionEndedError extends Error {
  constructor() {
    super('Customer session ended');
    this.name = 'CartSessionEndedError';
  }
}

export interface CartApi {
  get(cartId: string): Promise<Cart>;
  addItem(cartId: string, item: AddCartItemDto): Promise<Cart>;
  updateItem(cartId: string, itemId: string, quantity: number): Promise<Cart>;
  removeItem(cartId: string, itemId: string): Promise<Cart>;
}

export function cartOwnerOf(cart: Pick<Cart, 'customerId'> | null): CartOwner {
  return cart?.customerId ? 'customer' : 'guest';
}

function unwrap(result: CustomerCartResult): Cart {
  if (result.ok) return result.cart;
  if (result.reason === 'not_found') throw new NotFoundError('Cart not found');
  if (result.reason === 'signed_out') throw new CartSessionEndedError();
  throw new Error('Cart request failed');
}

const guestCartApi: CartApi = {
  get: (cartId) => getStorefront().carts.get(cartId),
  addItem: (cartId, item) => getStorefront().carts.addItem(cartId, item),
  updateItem: (cartId, itemId, quantity) =>
    getStorefront().carts.updateItem(cartId, itemId, { quantity }),
  removeItem: (cartId, itemId) => getStorefront().carts.removeItem(cartId, itemId),
};

// Account carts need the shopper's httpOnly bearer, so they go through server actions.
const customerCartApi: CartApi = {
  get: async (cartId) => unwrap(await getCustomerCart(cartId)),
  addItem: async (cartId, item) => unwrap(await addCustomerCartItem(cartId, item)),
  updateItem: async (cartId, itemId, quantity) =>
    unwrap(await updateCustomerCartItem(cartId, itemId, quantity)),
  removeItem: async (cartId, itemId) => unwrap(await removeCustomerCartItem(cartId, itemId)),
};

/** Cart reads and line writes for the cart the browser holds, by who owns it. */
export function cartApiFor(owner: CartOwner): CartApi {
  return owner === 'customer' ? customerCartApi : guestCartApi;
}
