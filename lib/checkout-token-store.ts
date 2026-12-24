import type { CheckoutTokenStore } from '@aimee.shop/sdk/storefront';

const STORAGE_KEY = 'aimee-checkout-tokens';
const MAX_ENTRIES = 10;

interface Entry {
  token: string;
  cartId?: string;
}

type Entries = Record<string, Entry>;

/**
 * Checkout session tokens (X-Checkout-Token) in localStorage, which every tab
 * of the browser shares. core-api replaces the token when another tab resumes
 * the session, so each call reads the current one.
 */
class LocalStorageCheckoutTokenStore implements CheckoutTokenStore {
  get(checkoutId: string): string | undefined {
    return this.read()[checkoutId]?.token;
  }

  set(checkoutId: string, token: string): void {
    const entries = this.read();
    const cartId = entries[checkoutId]?.cartId;
    delete entries[checkoutId];
    entries[checkoutId] = { token, cartId };
    this.write(entries);
  }

  delete(checkoutId: string): void {
    const entries = this.read();
    delete entries[checkoutId];
    this.write(entries);
  }

  clear(): void {
    this.write({});
  }

  /** Record which cart a stored session belongs to. */
  rememberCart(checkoutId: string, cartId: string): void {
    const entries = this.read();
    const entry = entries[checkoutId];
    if (!entry) return;
    entry.cartId = cartId;
    this.write(entries);
  }

  /** The newest token stored for a cart, to resume its open session. */
  tokenForCart(cartId: string): string | undefined {
    return Object.values(this.read()).findLast((entry) => entry.cartId === cartId)
      ?.token;
  }

  private read(): Entries {
    try {
      return JSON.parse(
        window.localStorage.getItem(STORAGE_KEY) ?? '{}'
      ) as Entries;
    } catch {
      return {};
    }
  }

  private write(entries: Entries): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(
          Object.fromEntries(Object.entries(entries).slice(-MAX_ENTRIES))
        )
      );
    } catch (error) {
      console.error('[checkout] could not store the checkout session token', error);
    }
  }
}

export const checkoutTokenStore = new LocalStorageCheckoutTokenStore();
