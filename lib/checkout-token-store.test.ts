import { beforeEach, describe, expect, it } from 'vitest';
import { checkoutTokenStore } from '@/lib/checkout-token-store';

beforeEach(() => {
  window.localStorage.clear();
});

describe('checkoutTokenStore', () => {
  it('[CHKOUT-16] reads the token another tab rotated to', () => {
    checkoutTokenStore.set('chk-1', 'tok-1');

    // What a second tab does: it writes the shared storage, not this instance.
    window.localStorage.setItem(
      'aimee-checkout-tokens',
      JSON.stringify({ 'chk-1': { token: 'tok-2' } })
    );

    expect(checkoutTokenStore.get('chk-1')).toBe('tok-2');
  });
});
