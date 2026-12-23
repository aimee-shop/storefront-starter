import 'server-only';
import { NotFoundError } from '@aimee.shop/sdk';
import { createStorefrontClient } from '@aimee.shop/sdk/storefront';
import { config } from '@/lib/config';
import { getCustomerSessionWithToken } from '@/lib/customer-session';

export type CheckoutProof = 'proven' | 'refused' | 'unavailable';

/**
 * Check that the browser calling a server action may act on this checkout
 * session.
 *
 * Server actions call core-api with the secret key, and core-api does not check
 * the session token on those calls. So before a server action prepares payment
 * or completes, it reads the session the way the shopper would: publishable
 * key, the browser's session token, and the signed-in shopper's bearer when
 * there is one. core-api answers a missing or wrong proof with 404.
 */
export async function proveCheckoutSession(
  checkoutId: string,
  checkoutToken: string | undefined
): Promise<CheckoutProof> {
  if (!config.publishableKey) {
    console.error(
      '[checkout] cannot check the checkout session proof: NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY is not set'
    );
    return 'unavailable';
  }
  const client = createStorefrontClient({
    publishableKey: config.publishableKey,
    storeId: config.storeId,
    baseUrl: config.coreApiUrl,
  });
  try {
    const signedIn = await getCustomerSessionWithToken();
    const checkout = signedIn
      ? client.checkout.withCustomer(signedIn.accessToken)
      : client.checkout;
    await checkout.get(checkoutId, checkoutToken ? { checkoutToken } : {});
    return 'proven';
  } catch (error) {
    if (error instanceof NotFoundError) return 'refused';
    console.error('[checkout] checkout session proof read failed', error);
    return 'unavailable';
  }
}
