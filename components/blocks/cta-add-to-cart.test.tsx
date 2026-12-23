import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '@aimee.shop/blocks';
import { PRODUCT_ID, VARIANT_A, makeIntentCart, ran } from '@/test/cart-fixtures';

const { submitCartIntent } = vi.hoisted(() => ({ submitCartIntent: vi.fn() }));

vi.mock('@/app/(storefront)/cart/add/actions', () => ({ submitCartIntent }));
vi.mock('@/lib/storefront-client', () => ({ getStorefront: () => ({ carts: {} }) }));
vi.mock('@/components/blocks/custom-blocks', () => ({
  customBlockComponents: {},
}));

import { onCartAdd } from '@/lib/cart-analytics';
import { resetCartStoreInternals, useCartStore } from '@/stores/cart-store';
import { StorefrontBlockRenderer } from './BlockPage';

const cartCta = {
  text: 'Add filter',
  action: 'add_to_cart' as const,
  style: 'primary' as const,
  addToCart: { variantId: VARIANT_A, quantity: 2 },
};

// A cart CTA inside a column inside a container: the slot has to reach it.
const nested: Block[] = [
  {
    id: 'container-1',
    sortOrder: 0,
    type: 'container',
    content: {
      blocks: [
        {
          id: 'columns-1',
          sortOrder: 0,
          type: 'columns',
          content: {
            columns: [{ blocks: [{ id: 'cta-1', sortOrder: 0, type: 'cta', content: cartCta }] }],
          },
        },
      ],
    },
  },
];

beforeEach(() => {
  resetCartStoreInternals();
  useCartStore.setState({ cartId: null, cart: null, isLoading: false, notice: null });
});

describe('ctaAddToCart host slot', () => {
  it('[CDL-07] renders a nested cart CTA and adds once from the keyboard with an announced result', async () => {
    const listener = vi.fn();
    const unsubscribe = onCartAdd(listener);
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'complete',
        destination: 'cart',
        discount: 'not-requested',
        cart: makeIntentCart({ itemsCount: 2 }),
        lines: [{ variantId: VARIANT_A, quantity: 2, status: 'added', productId: PRODUCT_ID }],
      })
    );
    render(<StorefrontBlockRenderer blocks={nested} />);

    const button = screen.getByRole('button', { name: 'Add filter' });
    button.focus();
    await userEvent.keyboard('{Enter}');
    unsubscribe();

    expect(submitCartIntent).toHaveBeenCalledTimes(1);
    expect(submitCartIntent).toHaveBeenCalledWith(
      expect.objectContaining({ source: { kind: 'cta', variantId: VARIANT_A, quantity: 2 } })
    );
    expect(screen.getByRole('status')).toHaveTextContent('Added to your cart.');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toMatchObject({ source: 'cta' });
  });

  it('[CDL-07] shows the line reason and stays usable when the add is refused', async () => {
    submitCartIntent.mockResolvedValue(
      ran({
        status: 'none',
        lines: [
          {
            variantId: VARIANT_A,
            quantity: 2,
            status: 'rejected',
            reason: 'subscription-required',
            productId: PRODUCT_ID,
            productSlug: 'filter',
          },
        ],
      })
    );
    render(<StorefrontBlockRenderer blocks={nested} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add filter' }));

    expect(screen.getByRole('status')).toHaveTextContent('Add filter');
    expect(screen.getByRole('link', { name: /product/i })).toHaveAttribute(
      'href',
      '/products/filter'
    );
    expect(screen.getByRole('button', { name: 'Add filter' })).toBeEnabled();
    expect(useCartStore.getState().cartId).toBeNull();
  });
});
