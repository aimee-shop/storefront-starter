'use server';

import { shopperSdk } from '@/lib/shopper-sdk';
import type {
  CheckoutCompletionResult,
  CheckoutSession,
  CheckoutRefusalTotals,
} from '@aimee.shop/sdk';
import {
  CHECKOUT_REFUSAL_CODES,
  ConflictError,
  getCheckoutRefusal,
  ValidationError,
} from '@aimee.shop/sdk';
import { config } from '@/lib/config';
import {
  isCheckoutSessionId,
  type CheckoutPaymentIntent,
} from '@/lib/checkout-payment';
import { proveCheckoutSession } from '@/lib/checkout-proof';
import { getCustomerSessionWithToken } from '@/lib/customer-session';

export interface CreateCustomerCheckoutInput {
  cartId: string;
  /** The cart's guest token, when the cart was started as a guest. */
  guestToken?: string;
  /** The browser's session token for this cart's open session, if it has one. */
  checkoutToken?: string;
}

/**
 * - ok: `checkoutToken` is the session token the browser must send (X-Checkout-Token).
 * - signed_out: no valid customer session; the browser creates as a guest.
 * - cart_inactive: the cart is no longer active (CART_NOT_ACTIVE).
 * - failed: anything else.
 */
export type CreateCustomerCheckoutResult =
  | { ok: true; session: CheckoutSession; checkoutToken?: string }
  | { ok: false; reason: 'signed_out' | 'cart_inactive' | 'failed' };

/** The session token goes back to the browser, which has no customer bearer to prove the session. */
function withToken(session: CheckoutSession): CreateCustomerCheckoutResult {
  return session.accessToken
    ? { ok: true, session, checkoutToken: session.accessToken }
    : { ok: true, session };
}

function isCartNotActive(error: unknown): boolean {
  return (
    error instanceof ValidationError &&
    error.errors.some((field) => field.code === 'CART_NOT_ACTIVE')
  );
}

/**
 * Create the checkout session as the signed-in shopper. The customer token is
 * an httpOnly cookie, so a browser create reaches the Core API with the
 * publishable key only and the session has no customerId (payments then
 * cannot bind the shopper's saved Stripe customer). This makes the same
 * shopper request with the shopper's bearer added.
 */
export async function createCustomerCheckoutSession(
  input: CreateCustomerCheckoutInput
): Promise<CreateCustomerCheckoutResult> {
  if (!config.apiKey) {
    console.error(
      '[checkout] cannot create a customer checkout: AIMEE_API_KEY is not set'
    );
    return { ok: false, reason: 'failed' };
  }
  const signedIn = await getCustomerSessionWithToken();
  if (!signedIn) return { ok: false, reason: 'signed_out' };

  const checkout = (await shopperSdk()).checkout.withCustomer(signedIn.accessToken);
  const proof = input.checkoutToken
    ? { checkoutToken: input.checkoutToken }
    : {};
  try {
    try {
      const session = await checkout.create(
        {
          cartId: input.cartId,
          ...(input.guestToken ? { guestToken: input.guestToken } : {}),
        },
        proof
      );
      return withToken(session);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      // The cart already has an open session; the bearer proves it. A list
      // carries no token, so binding the customer rotates and returns one.
      const existing = (await checkout.listByCart(input.cartId)).data[0];
      if (!existing) throw error;
      return withToken(
        await checkout.update(existing.id, { customerId: signedIn.customer.id })
      );
    }
  } catch (error) {
    if (isCartNotActive(error)) return { ok: false, reason: 'cart_inactive' };
    console.error('[checkout] customer checkout create failed', error);
    return { ok: false, reason: 'failed' };
  }
}

export interface PrepareCheckoutPaymentInput {
  checkoutId: string;
  /** Checkout revision whose total the shopper accepted (from totals/session). */
  revision: number;
  /**
   * Bind the customer's Stripe customer to the intent. Needed to pay with a
   * saved card; also vaults a newly entered card, so send it only when the
   * shopper chose a saved card or asked to save the new one. Registered
   * customers only.
   */
  savePaymentMethod?: boolean;
  /** The browser's session token (X-Checkout-Token) for this checkout. */
  checkoutToken?: string;
}

/**
 * Why preparePayment refused:
 * - stale: the priced total changed; `revision`/`totals` carry the new price
 *   when the API sent it. The shopper must review it before paying.
 * - shipping: the selected shipping rate is no longer offered; pick another.
 * - retry: transient; the same call can succeed after `retryAfterSeconds`.
 * - failed: anything else.
 */
export type PrepareRefusalReason = 'stale' | 'shipping' | 'retry' | 'failed';

export type PrepareCheckoutPaymentResult =
  | { ok: true; intent: CheckoutPaymentIntent }
  | {
      ok: false;
      message: string;
      reason: PrepareRefusalReason;
      revision?: number;
      totals?: CheckoutRefusalTotals;
      retryAfterSeconds?: number;
    };

// Compensation statuses where the payment is (being) returned to the shopper.
const RETURNED_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'undone',
  'refund_accepted',
]);

const STALE_CODES: ReadonlySet<string> = new Set([
  CHECKOUT_REFUSAL_CODES.CHECKOUT_REVISION_CHANGED,
  CHECKOUT_REFUSAL_CODES.CHECKOUT_CART_CHANGED,
  CHECKOUT_REFUSAL_CODES.SHIPPING_RATE_CHANGED,
]);

// The same prepare call can succeed shortly: an attempt being retired, a
// concurrent revision write, preparation still running, or a shipping requote.
const RETRY_CODES: ReadonlySet<string> = new Set([
  CHECKOUT_REFUSAL_CODES.CHECKOUT_ATTEMPT_RETIRING,
  CHECKOUT_REFUSAL_CODES.CHECKOUT_REVISION_CONFLICT,
  CHECKOUT_REFUSAL_CODES.CHECKOUT_ATTEMPT_NOT_READY,
  CHECKOUT_REFUSAL_CODES.SHIPPING_QUOTE_UNAVAILABLE,
]);

/**
 * Price the checkout server-side and freeze that total in a payment attempt
 * (checkout.preparePayment). The browser never sends an amount: the platform
 * prices the session, so the client cannot undercharge. Calling again with the
 * same revision returns the same intent while it can still be paid.
 *
 * Requires the API key to hold `checkout:complete` (secret key, server only).
 */
export async function prepareCheckoutPayment(
  input: PrepareCheckoutPaymentInput
): Promise<PrepareCheckoutPaymentResult> {
  if (!config.apiKey) {
    return {
      ok: false,
      reason: 'failed',
      message:
        'Payment is not configured (missing AIMEE_API_KEY). Contact the store administrator.',
    };
  }
  if (!isCheckoutSessionId(input.checkoutId)) {
    return { ok: false, reason: 'failed', message: 'No checkout session.' };
  }

  const signedIn = await getCustomerSessionWithToken();
  const proof = await proveCheckoutSession(input.checkoutId, input.checkoutToken, signedIn?.accessToken);
  if (proof !== 'proven') {
    return {
      ok: false,
      reason: 'failed',
      message:
        proof === 'refused'
          ? 'This checkout is no longer available. Refresh the page to start again.'
          : 'Could not start payment. Please try again.',
    };
  }

  try {
    const prepared = await (await shopperSdk(signedIn?.accessToken)).checkout.preparePayment(
      input.checkoutId,
      {
        revision: input.revision,
        provider: 'stripe',
        ...(input.savePaymentMethod ? { savePaymentMethod: true } : {}),
      },
      input.checkoutToken ? { checkoutToken: input.checkoutToken } : {}
    );
    if (!prepared.publishableKey || !prepared.clientSecret) {
      throw new Error('Payment service returned an incomplete response.');
    }
    return {
      ok: true,
      intent: {
        clientSecret: prepared.clientSecret,
        paymentIntentId: prepared.paymentIntentId,
        publishableKey: prepared.publishableKey,
        revision: prepared.revision,
        status: prepared.status,
      },
    };
  } catch (error) {
    const refusal = getCheckoutRefusal(error);
    if (refusal && STALE_CODES.has(refusal.code)) {
      return {
        ok: false,
        reason: 'stale',
        message: 'Your order total changed. Review the updated total and try again.',
        ...(refusal.revision !== undefined ? { revision: refusal.revision } : {}),
        ...(refusal.totals ? { totals: refusal.totals } : {}),
      };
    }
    if (refusal?.code === CHECKOUT_REFUSAL_CODES.SHIPPING_RATE_UNAVAILABLE) {
      return {
        ok: false,
        reason: 'shipping',
        message: 'That shipping method is no longer available. Choose another.',
      };
    }
    if (refusal && RETRY_CODES.has(refusal.code)) {
      return {
        ok: false,
        reason: 'retry',
        message: 'Could not start payment. Please try again.',
        ...(refusal.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: refusal.retryAfterSeconds }
          : {}),
      };
    }
    if (refusal?.code === CHECKOUT_REFUSAL_CODES.CHECKOUT_PAYMENT_TAKEN) {
      return {
        ok: false,
        reason: 'failed',
        message:
          'A payment for this checkout was already received. Check your email or contact support before paying again.',
      };
    }
    // Log server-side; never pass raw upstream payloads to the client.
    console.error('[checkout] preparePayment failed', error);
    return {
      ok: false,
      reason: 'failed',
      message: 'Could not start payment. Please try again.',
    };
  }
}

export interface CompleteCheckoutSessionInput {
  checkoutId: string;
  paymentIntentId: string;
  /** The browser's session token (X-Checkout-Token) for this checkout. */
  checkoutToken?: string;
}

// Like PrepareCheckoutPaymentResult: a thrown server action error reaches a
// production client only as React error #441, so refusals come back as a
// result the shopper can read.
export type CompleteCheckoutSessionResult =
  | { ok: true; completion: CheckoutCompletionResult }
  | { ok: false; message: string };

/**
 * Complete checkout and create the order (server-side).
 *
 * Uses AIMEE_API_KEY -- checkout:complete is outside the publishable-key
 * permission ceiling. The browser only sends checkoutId + paymentIntentId
 * after Stripe client-side confirmation (incl. 3DS), plus its session token.
 *
 * Requires the API key to hold `checkout:complete` (and related reads).
 */
export async function completeCheckoutSession(
  input: CompleteCheckoutSessionInput
): Promise<CompleteCheckoutSessionResult> {
  if (!isCheckoutSessionId(input.checkoutId)) {
    return { ok: false, message: 'No checkout session.' };
  }
  if (!input.paymentIntentId) {
    return { ok: false, message: 'Missing payment confirmation.' };
  }
  if (!config.apiKey) {
    return {
      ok: false,
      message:
        'Checkout completion is not configured (missing AIMEE_API_KEY). Contact the store administrator.',
    };
  }

  const signedIn = await getCustomerSessionWithToken();
  const proof = await proveCheckoutSession(input.checkoutId, input.checkoutToken, signedIn?.accessToken);
  if (proof !== 'proven') {
    return {
      ok: false,
      message:
        proof === 'refused'
          ? 'We could not confirm this checkout belongs to this browser, so the order was not placed. If you were charged, contact support with your payment confirmation.'
          : 'Payment succeeded but order completion failed. Please contact support with your payment confirmation.',
    };
  }

  try {
    const completion = await (await shopperSdk(signedIn?.accessToken)).checkout.complete(
      input.checkoutId,
      {
        paymentIntentId: input.paymentIntentId,
        // MVP has no separate terms checkbox on the payment step.
        termsAccepted: true,
      },
      // One key per paid attempt: a retry or double submit replays the
      // first completion instead of completing twice.
      {
        idempotencyKey: `checkout-complete:${input.checkoutId}:${input.paymentIntentId}`,
        ...(input.checkoutToken ? { checkoutToken: input.checkoutToken } : {}),
      }
    );
    return { ok: true, completion };
  } catch (error) {
    console.error('[checkout] complete failed', error);
    const compensation = getCheckoutRefusal(error)?.compensation;
    if (compensation && RETURNED_STATUSES.has(compensation.status)) {
      return {
        ok: false,
        message:
          'We could not complete your order, and your payment is being returned. Please try again.',
      };
    }
    if (error instanceof Error && /expir/i.test(error.message)) {
      return {
        ok: false,
        message:
          'This checkout session has expired. Return to your cart and try again.',
      };
    }
    return {
      ok: false,
      message:
        'Payment succeeded but order completion failed. Please contact support with your payment confirmation.',
    };
  }
}
