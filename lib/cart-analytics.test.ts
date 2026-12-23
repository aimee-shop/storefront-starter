import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CartIntentResult } from '@aimee.shop/sdk/storefront';
import { CART_ID, PRODUCT_ID, VARIANT_A, makeIntentCart } from '@/test/cart-fixtures';
import { onCartAdd, readCartCampaign, reportCartIntent } from './cart-analytics';

const CAMPAIGN = { utm_source: 'newsletter', utm_campaign: 'winter' };

function added(): CartIntentResult {
  return {
    status: 'complete',
    destination: 'cart',
    discount: 'not-requested',
    cart: makeIntentCart(),
    campaign: CAMPAIGN,
    lines: [{ variantId: VARIANT_A, quantity: 1, status: 'added', productId: PRODUCT_ID }],
  };
}

function setConsent(categories: string[] | null) {
  document.cookie =
    categories === null
      ? 'aimee_consent_categories=; max-age=0; path=/'
      : `aimee_consent_categories=${encodeURIComponent(JSON.stringify(categories))}; path=/`;
}

afterEach(() => {
  setConsent(null);
  sessionStorage.clear();
});

describe('cart analytics', () => {
  it('[CDL-09] drops campaign context from the event and storage without analytics consent', () => {
    const listener = vi.fn();
    const unsubscribe = onCartAdd(listener);
    reportCartIntent(added(), 'link');
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).not.toHaveProperty('campaign');
    expect(sessionStorage.length).toBe(0);
    setConsent(['analytics']);
    expect(readCartCampaign(CART_ID)).toBeUndefined();
  });

  it('[CDL-09] keeps campaign context for the cart with consent and stops returning it once consent is withdrawn', () => {
    setConsent(['analytics']);
    const listener = vi.fn();
    const unsubscribe = onCartAdd(listener);
    reportCartIntent(added(), 'link');
    unsubscribe();

    expect(listener.mock.calls[0][0].campaign).toEqual(CAMPAIGN);
    expect(readCartCampaign(CART_ID)).toEqual(CAMPAIGN);
    expect(readCartCampaign('another-cart')).toBeUndefined();

    setConsent([]);
    expect(readCartCampaign(CART_ID)).toBeUndefined();
  });
});
