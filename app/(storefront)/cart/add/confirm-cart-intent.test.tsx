import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CART_ID,
  PRODUCT_ID,
  VARIANT_A,
  VARIANT_B,
  makeIntentCart,
  ran,
} from '@/test/cart-fixtures';

const { submitCartIntent, replace, cartsGet } = vi.hoisted(() => ({
  submitCartIntent: vi.fn(),
  replace: vi.fn(),
  cartsGet: vi.fn(),
}));

vi.mock('@/app/(storefront)/cart/add/actions', () => ({ submitCartIntent }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/storefront-client', () => ({
  getStorefront: () => ({ carts: { get: cartsGet } }),
}));

import { onCartAdd } from '@/lib/cart-analytics';
import { resetCartStoreInternals, useCartStore } from '@/stores/cart-store';
import { ConfirmCartIntent } from './ConfirmCartIntent';

const TARGET = `/cart/add?items=${VARIANT_A}:2,${VARIANT_B}:1&to=checkout`;

function renderConfirm() {
  return render(
    <ConfirmCartIntent
      target={TARGET}
      destination="checkout"
      lines={[
        { variantId: VARIANT_A, quantity: 2, label: 'Filter (F-1)' },
        { variantId: VARIANT_B, quantity: 1, label: 'Hose (H-1)' },
      ]}
    />
  );
}

beforeEach(() => {
  resetCartStoreInternals();
  useCartStore.setState({ cartId: null, cart: null, isLoading: false, notice: null });
});

describe('ConfirmCartIntent', () => {
  it('[CDL-02] sends one POST for a double click while the first is in flight', async () => {
    let finish: (value: unknown) => void = () => {};
    submitCartIntent.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderConfirm();
    const button = screen.getByRole('button', { name: 'Add and check out' });

    await userEvent.dblClick(button);
    expect(submitCartIntent).toHaveBeenCalledTimes(1);
    expect(submitCartIntent).toHaveBeenCalledWith(
      expect.objectContaining({ source: { kind: 'link', target: TARGET } })
    );

    await act(async () => {
      finish({ kind: 'invalid' });
    });
    expect(submitCartIntent).toHaveBeenCalledTimes(1);
  });

  it('[CDL-02] does not resubmit after a lost response; refreshes the known cart and sends the shopper to review', async () => {
    useCartStore.setState({ cartId: CART_ID, cart: makeIntentCart() });
    submitCartIntent.mockRejectedValue(new Error('network'));
    cartsGet.mockResolvedValue(makeIntentCart({ itemsCount: 2 }));
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));

    expect(submitCartIntent).toHaveBeenCalledTimes(1);
    expect(cartsGet).toHaveBeenCalledWith(CART_ID);
    expect(replace).toHaveBeenCalledWith('/cart');
    expect(useCartStore.getState().notice?.title).toMatch(/could not confirm/);
  });

  it('[CDL-06] goes to checkout only when every line and the promo succeeded', async () => {
    const cart = makeIntentCart({ itemsCount: 3 });
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'complete',
        destination: 'checkout',
        discount: 'applied',
        cart,
        lines: [
          { variantId: VARIANT_A, quantity: 2, status: 'added', productId: PRODUCT_ID },
          { variantId: VARIANT_B, quantity: 1, status: 'added', productId: PRODUCT_ID },
        ],
      })
    );
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));

    expect(replace).toHaveBeenCalledWith('/checkout');
    expect(useCartStore.getState().cartId).toBe(CART_ID);
    expect(JSON.parse(localStorage.getItem('aimee-cart') ?? '{}').state.cartId).toBe(CART_ID);
  });

  it('[CDL-06] lands a partial result on the cart with the rejected line named', async () => {
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'partial',
        destination: 'cart',
        discount: 'not-attempted',
        cart: makeIntentCart(),
        lines: [
          { variantId: VARIANT_A, quantity: 2, status: 'added', productId: PRODUCT_ID },
          { variantId: VARIANT_B, quantity: 1, status: 'rejected', reason: 'unavailable' },
        ],
      })
    );
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));

    expect(replace).toHaveBeenCalledWith('/cart');
    expect(useCartStore.getState().notice?.lines).toEqual([
      { variantId: VARIANT_B, message: 'Hose (H-1) is not available.' },
    ]);
  });

  it('[CDL-06] stays on the confirmation when nothing was added', async () => {
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'none',
        lines: [
          { variantId: VARIANT_A, quantity: 2, status: 'rejected', reason: 'cart-rejected' },
          { variantId: VARIANT_B, quantity: 1, status: 'rejected', reason: 'unavailable' },
        ],
      })
    );
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));

    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Nothing was added to your cart.');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Filter (F-1) could not be added in that quantity.'
    );
  });

  it('[CDL-09] emits one add event with the confirmed deltas only', async () => {
    const listener = vi.fn();
    const unsubscribe = onCartAdd(listener);
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'partial',
        destination: 'cart',
        discount: 'not-attempted',
        cart: makeIntentCart(),
        lines: [
          { variantId: VARIANT_A, quantity: 2, status: 'added', productId: PRODUCT_ID },
          { variantId: VARIANT_B, quantity: 1, status: 'unknown' },
        ],
      })
    );
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toMatchObject({
      source: 'link',
      cartId: CART_ID,
      lines: [{ variantId: VARIANT_A, productId: PRODUCT_ID, quantity: 2 }],
    });
    expect(listener.mock.calls[0][0].lines).toHaveLength(1);
  });

  it('[CDL-09] emits nothing when every line failed', async () => {
    const listener = vi.fn();
    const unsubscribe = onCartAdd(listener);
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'none',
        lines: [{ variantId: VARIANT_A, quantity: 2, status: 'rejected', reason: 'unavailable' }],
      })
    );
    renderConfirm();

    await userEvent.click(screen.getByRole('button', { name: 'Add and check out' }));
    unsubscribe();

    expect(listener).not.toHaveBeenCalled();
  });
});
