import 'server-only';
import { shopperSdk } from '@/lib/shopper-sdk';
import { NotFoundError } from '@aimee.shop/sdk';
import { config } from '@/lib/config';

export type CheckoutProof = 'proven' | 'refused' | 'unavailable';

// Read through the same shopper-scoped server client as the payment calls.
// Core checks the session token or the bound customer and returns 404 on refusal.
export async function proveCheckoutSession(
  checkoutId: string,
  checkoutToken: string | undefined,
  accessToken?: string
): Promise<CheckoutProof> {
  if (!config.apiKey) {
    console.error(
      '[checkout] cannot check the checkout session proof: AIMEE_API_KEY is not set'
    );
    return 'unavailable';
  }
  const client = await shopperSdk();
  try {
    const checkout = accessToken ? client.checkout.withCustomer(accessToken) : client.checkout;
    await checkout.get(checkoutId, checkoutToken ? { checkoutToken } : {});
    return 'proven';
  } catch (error) {
    if (error instanceof NotFoundError) return 'refused';
    console.error('[checkout] checkout session proof read failed', error);
    return 'unavailable';
  }
}
