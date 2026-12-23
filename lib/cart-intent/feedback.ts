import type { Cart } from '@aimee.shop/sdk';
import type { CartIntentLineResult } from '@aimee.shop/sdk/storefront';
import type { CartIntentResponse } from './types';

/** One line the shopper should know about, with a link when they can fix it. */
export interface CartIntentLineMessage {
  variantId: string;
  message: string;
  href?: string;
}

/** Shown on the cart page after a link or CTA lands there with something to review. */
export interface CartIntentNotice {
  title: string;
  lines: CartIntentLineMessage[];
}

export type CartIntentFeedback =
  /** Every line added (and the promo applied, when one was requested). */
  | { state: 'added'; destination: 'cart' | 'checkout' }
  /** Some lines added, or the promo was refused: review in the cart. */
  | { state: 'review'; notice: CartIntentNotice }
  /** Nothing was added. Stay on the page and show why. */
  | { state: 'failed'; message: string; lines: CartIntentLineMessage[] }
  /** The outcome is not known. Never retried; the shopper reviews the cart. */
  | { state: 'unknown'; notice: CartIntentNotice };

const UNKNOWN_MESSAGE =
  'We could not confirm whether your cart changed. Check your cart before trying again.';

function lineMessage(
  line: CartIntentLineResult,
  labels: Readonly<Record<string, string>>
): CartIntentLineMessage | null {
  const name = labels[line.variantId] ?? 'An item';
  switch (line.status) {
    case 'added':
      return null;
    case 'unknown':
      return { variantId: line.variantId, message: `${name} may not have been added.` };
    case 'not-attempted':
      return { variantId: line.variantId, message: `${name} was not added.` };
    case 'rejected':
      switch (line.reason) {
        case 'subscription-required':
          return {
            variantId: line.variantId,
            message: `${name} has subscription options. Choose how to buy it on the product page.`,
            href: `/products/${encodeURIComponent(line.productSlug)}`,
          };
        case 'cart-rejected':
          return {
            variantId: line.variantId,
            message: `${name} could not be added in that quantity.`,
          };
        case 'plan-unavailable':
          return {
            variantId: line.variantId,
            message: `${name} could not be checked right now. Try again later.`,
          };
        case 'unavailable':
          return { variantId: line.variantId, message: `${name} is not available.` };
      }
  }
}

function lineMessages(
  lines: readonly CartIntentLineResult[],
  labels: Readonly<Record<string, string>>
): CartIntentLineMessage[] {
  return lines.flatMap((line) => {
    const message = lineMessage(line, labels);
    return message ? [message] : [];
  });
}

/**
 * Turn the server response into what the shopper sees and where they go.
 * Labels are display names by variant ID, when the caller has them.
 */
export function describeCartIntent(
  response: CartIntentResponse | null,
  labels: Readonly<Record<string, string>> = {}
): CartIntentFeedback {
  if (!response) return { state: 'unknown', notice: { title: UNKNOWN_MESSAGE, lines: [] } };
  switch (response.kind) {
    case 'invalid':
      return { state: 'failed', message: 'This cart link is not valid.', lines: [] };
    case 'unavailable':
      return {
        state: 'failed',
        message: 'Adding to your cart is not available right now. Nothing was added.',
        lines: [],
      };
    case 'claim-failed':
      return {
        state: 'failed',
        message: 'We could not move your cart to your account. Nothing was added.',
        lines: [],
      };
    case 'claim-unknown':
      return { state: 'unknown', notice: { title: UNKNOWN_MESSAGE, lines: [] } };
    case 'ran':
      break;
  }

  const result = response.result;
  const lines = lineMessages(result.lines, labels);
  switch (result.status) {
    case 'complete':
      return { state: 'added', destination: result.destination };
    case 'partial':
      return {
        state: 'review',
        notice: {
          title:
            result.discount === 'rejected'
              ? 'Your items were added, but the promo code could not be applied. Your other codes are unchanged.'
              : 'Some items could not be added. The rest are in your cart.',
          lines,
        },
      };
    case 'none':
      return { state: 'failed', message: 'Nothing was added to your cart.', lines };
    case 'blocked':
      return {
        state: 'failed',
        message:
          result.reason === 'market-mismatch'
            ? 'Your cart is priced for a different region. Change your region or check out your current cart first. Nothing was added.'
            : result.reason === 'access-denied'
              ? 'Your session could not be confirmed. Sign in again and retry. Nothing was added.'
              : 'Your cart cannot be changed right now. Nothing was added.',
        lines: [],
      };
    case 'unknown':
      return { state: 'unknown', notice: { title: UNKNOWN_MESSAGE, lines } };
  }
}

/**
 * The cart the browser should hold after an intent: the freshest confirmed
 * snapshot, else the account cart a guest cart was moved into. Null keeps the
 * current cart (a blocked or invalid intent never replaces it).
 */
export function cartAfterIntent(response: CartIntentResponse | null): Cart | null {
  if (response?.kind !== 'ran') return null;
  const { result, claimedCart } = response;
  const refreshed = result.status === 'unknown' ? result.refreshedCart : undefined;
  return refreshed ?? result.cart ?? claimedCart ?? null;
}
