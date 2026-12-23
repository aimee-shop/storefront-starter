import type { Cart } from '@aimee.shop/sdk';
import type { CartIntentResult } from '@aimee.shop/sdk/storefront';
import type { ShopperMarketHint } from './market';

/** Where a deliberate cart intent came from. */
export type CartIntentSource =
  /** The raw `/cart/add?...` request target from the confirmation page. */
  | { kind: 'link'; target: string }
  /** A published CMS CTA with the add_to_cart action. */
  | { kind: 'cta'; variantId: string; quantity: number };

/** Browser state sent with a cart intent. None of it comes from the link. */
export interface CartIntentRequest {
  source: CartIntentSource;
  /** The browser's current cart and who owns it, from its last confirmed snapshot. */
  cart: { id: string; owner: 'guest' | 'customer' } | null;
  market: ShopperMarketHint;
}

export type CartIntentResponse =
  /** The link or CTA failed validation on the server. Nothing was written. */
  | { kind: 'invalid' }
  /** The store has no usable market or storefront key. Nothing was written. */
  | { kind: 'unavailable' }
  /** Moving the guest cart onto the signed-in account was refused. Nothing was written. */
  | { kind: 'claim-failed' }
  /** Moving the guest cart onto the account had an unknown outcome. Review the cart. */
  | { kind: 'claim-unknown' }
  | {
      kind: 'ran';
      result: CartIntentResult;
      /** The account cart the guest cart was moved into, when that happened first. */
      claimedCart?: Cart;
    };
