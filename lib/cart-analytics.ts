import type {
  CartCampaignContext,
  CartIntentLineResult,
  CartIntentResult,
} from '@aimee.shop/sdk/storefront';
import {
  isCustomerConsentGranted,
  readConsentCategoriesFromDocumentCookie,
} from '@/lib/apps/scripts/consent/customer-consent';

/** Consent category that allows campaign (UTM) context to be kept and reported. */
export const CAMPAIGN_CONSENT_CATEGORY = 'analytics';
const CAMPAIGN_STORAGE_KEY = 'aimee-cart-campaign';

export interface CartAddEventLine {
  variantId: string;
  productId: string;
  /** Quantity this intent added (a confirmed delta, not the line total). */
  quantity: number;
  sku?: string;
  name?: string;
  /** Unit price in minor units, as the cart returned it. */
  unitPrice?: string;
}

/** One confirmed add from a cart deep link or a CMS add-to-cart CTA. */
export interface CartAddEvent {
  source: 'link' | 'cta';
  cartId: string;
  currency: string;
  lines: CartAddEventLine[];
  /** Only present when the shopper allowed analytics consent and the link carried UTMs. */
  campaign?: CartCampaignContext;
}

export type CartAddListener = (event: CartAddEvent) => void;

const listeners = new Set<CartAddListener>();

/**
 * Host analytics hook. Register once on the client (GA4, Segment, a CDP...);
 * returns an unsubscribe function. The starter ships no emitter of its own.
 */
export function onCartAdd(listener: CartAddListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function hasCampaignConsent(): boolean {
  return isCustomerConsentGranted(
    CAMPAIGN_CONSENT_CATEGORY,
    readConsentCategoriesFromDocumentCookie()
  );
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function hasCampaign(campaign: CartCampaignContext | undefined): campaign is CartCampaignContext {
  return !!campaign && Object.values(campaign).some((value) => !!value);
}

/**
 * Campaign context for normal cart and checkout analytics: browser-session
 * scoped, tied to one cart, and only returned while consent still allows it.
 */
export function readCartCampaign(cartId: string): CartCampaignContext | undefined {
  if (!hasCampaignConsent()) return undefined;
  const raw = storage()?.getItem(CAMPAIGN_STORAGE_KEY);
  if (!raw) return undefined;
  try {
    const stored = JSON.parse(raw) as { cartId?: unknown; campaign?: CartCampaignContext };
    return stored.cartId === cartId && hasCampaign(stored.campaign) ? stored.campaign : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Report a cart intent result: one event with the confirmed deltas only.
 * Nothing for an intent with no added line (all failed, blocked, unknown before
 * any add). Campaign context is the SDK-sanitized UTM set, kept only with consent;
 * a CTA click carries none and never clears an earlier link's campaign.
 */
export function reportCartIntent(result: CartIntentResult, source: CartAddEvent['source']): void {
  const cart = result.cart;
  const added = result.lines.filter(
    (line): line is Extract<CartIntentLineResult, { status: 'added' }> => line.status === 'added'
  );
  if (!cart || added.length === 0) return;

  const consented = hasCampaignConsent();
  const campaign = consented && hasCampaign(result.campaign) ? result.campaign : undefined;
  if (campaign) {
    storage()?.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify({ cartId: cart.id, campaign }));
  }
  const eventCampaign = campaign ?? readCartCampaign(cart.id);

  const event: CartAddEvent = {
    source,
    cartId: cart.id,
    currency: cart.currency,
    lines: added.map((line) => {
      const cartLine = cart.items.find((item) => item.productVariantId === line.variantId);
      return {
        variantId: line.variantId,
        productId: line.productId,
        quantity: line.quantity,
        ...(cartLine
          ? { sku: cartLine.sku, name: cartLine.title, unitPrice: cartLine.unitPrice }
          : {}),
      };
    }),
    ...(eventCampaign ? { campaign: eventCampaign } : {}),
  };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (error) {
      console.error('[cart-analytics] listener failed', error);
    }
  }
}
