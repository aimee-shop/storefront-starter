'use server';

import { executeCartIntent } from '@/lib/cart-intent/server';
import type { CartIntentRequest, CartIntentResponse } from '@/lib/cart-intent/types';

/**
 * The one write path for cart deep links and CMS add-to-cart CTAs. A server
 * action is a same-origin POST: Next.js refuses it when Origin and Host differ.
 * GET/HEAD renders of /cart/add never call it.
 */
export async function submitCartIntent(request: CartIntentRequest): Promise<CartIntentResponse> {
  return executeCartIntent(request);
}
