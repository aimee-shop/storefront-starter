import 'server-only';

import { cookies } from 'next/headers';
import {
  AimeeError,
  NotFoundError,
  ValidationError,
  createStorefrontClient,
  parseCartDeepLink,
  runCartIntent,
  type CartIntent,
  type CartIntentContext,
} from '@aimee.shop/sdk/storefront';
import type { Cart } from '@aimee.shop/sdk';
import { config } from '@/lib/config';
import { getCustomerSessionWithToken } from '@/lib/customer-session';
import { GEO_COUNTRY_COOKIE } from '@/lib/geo-country';
import { sdk } from '@/lib/sdk';
import { getEnabledStoreMarkets } from '@/lib/store-markets';
import { resolveIntentMarket } from './market';
import type { CartIntentRequest, CartIntentResponse } from './types';

const MAX_CART_ID_LENGTH = 64;
const KNOWN_REFUSALS: ReadonlySet<number> = new Set([400, 401, 403, 409, 422, 429]);

function intentFromRequest(request: CartIntentRequest): CartIntent {
  if (request.source.kind === 'link') {
    // Reparse the raw target on the server; the confirmation page's parse is not trusted.
    return parseCartDeepLink(request.source.target);
  }
  // A CMS CTA is one line and always lands in the cart; the runner validates it.
  return {
    items: [{ variantId: request.source.variantId, quantity: request.source.quantity }],
    destination: 'cart',
  };
}

/**
 * Run a deliberate cart intent (confirmation button or CMS CTA) on the server.
 *
 * Called only from the POST server action; Next.js rejects a server action whose
 * Origin does not match the host. The caller holds the browser cart mutation lock.
 * Nothing here retries a write: the SDK runner stops on an unknown outcome.
 */
export async function executeCartIntent(request: CartIntentRequest): Promise<CartIntentResponse> {
  let intent: CartIntent;
  try {
    intent = intentFromRequest(request);
  } catch (error) {
    if (error instanceof ValidationError) return { kind: 'invalid' };
    throw error;
  }

  if (!config.publishableKey || !config.storeId) return { kind: 'unavailable' };
  const market = resolveIntentMarket(
    await getEnabledStoreMarkets(),
    request.market,
    (await cookies()).get(GEO_COUNTRY_COOKIE)?.value ?? null
  );
  if (!market) return { kind: 'unavailable' };

  let session: Awaited<ReturnType<typeof getCustomerSessionWithToken>>;
  try {
    session = await getCustomerSessionWithToken();
  } catch {
    return { kind: 'unavailable' };
  }

  // Cart methods use the publishable key; a signed-in shopper's bearer is added
  // by the runner (carts.withCustomer) and never leaves the server.
  const carts = createStorefrontClient({
    publishableKey: config.publishableKey,
    storeId: config.storeId,
    baseUrl: config.coreApiUrl,
  }).carts;

  const browserCart =
    request.cart && request.cart.id.length <= MAX_CART_ID_LENGTH ? request.cart : null;
  let cartId = browserCart?.id;
  let claimedCart: Cart | undefined;

  if (session && browserCart?.owner === 'guest') {
    // The starter starts every cart as a guest cart. The runner only uses a
    // signed-in shopper's own carts, so move the guest cart onto the account
    // first (merges into their active cart, or assigns it). Lines and codes stay.
    try {
      claimedCart = await carts.withCustomer(session.accessToken).claim(browserCart.id);
      cartId = claimedCart.id;
    } catch (error) {
      if (error instanceof NotFoundError) {
        cartId = undefined;
      } else if (error instanceof AimeeError && KNOWN_REFUSALS.has(error.statusCode)) {
        // Includes an auth refusal: never fall back to running as a guest.
        return { kind: 'claim-failed' };
      } else {
        // The claim may have committed. Stop; the browser refreshes the known cart.
        return { kind: 'claim-unknown' };
      }
    }
  } else if (!session && browserCart?.owner === 'customer') {
    // A signed-out browser holding an account cart: never touch it as a guest.
    cartId = undefined;
  }

  const shopper: CartIntentContext['shopper'] = session
    ? { kind: 'customer', customerId: session.customer.id, accessToken: session.accessToken }
    : { kind: 'guest' };

  const result = await runCartIntent(
    {
      variants: sdk.variants,
      products: sdk.products,
      storefront: { plans: sdk.storefront.plans },
      carts,
    },
    intent,
    {
      storeId: config.storeId,
      marketId: market.marketId,
      currency: market.currency,
      ...(market.country ? { region: { country: market.country } } : {}),
      ...(cartId ? { cartId } : {}),
      shopper,
    }
  );
  return { kind: 'ran', result, ...(claimedCart ? { claimedCart } : {}) };
}
