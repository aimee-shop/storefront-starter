import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_ID, VARIANT_A } from '@/test/cart-fixtures';

const { headerValue, variantsGet, productsGet, submitCartIntent } = vi.hoisted(() => ({
  headerValue: { current: null as string | null },
  variantsGet: vi.fn(),
  productsGet: vi.fn(),
  submitCartIntent: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(headerValue.current ? { 'x-aimee-cart-intent-target': headerValue.current } : {}),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/lib/config', () => ({ config: { storeId: 'store' } }));
vi.mock('@/lib/sdk', () => ({
  sdk: { variants: { get: variantsGet }, products: { get: productsGet } },
}));
vi.mock('./actions', () => ({ submitCartIntent }));
vi.mock('@/lib/storefront-client', () => ({ getStorefront: () => ({ carts: {} }) }));

import CartAddPage from './page';

beforeEach(() => {
  variantsGet.mockResolvedValue({
    id: VARIANT_A,
    storeId: 'store',
    productId: PRODUCT_ID,
    sku: 'F-1',
    isEnabled: true,
    deletedAt: null,
  });
  productsGet.mockResolvedValue({ id: PRODUCT_ID, storeId: 'store', name: 'Filter' });
});

describe('cart deep link page', () => {
  it('[CDL-02] renders a read-only confirmation on GET and writes nothing', async () => {
    headerValue.current = `/cart/add?items=${VARIANT_A}:2&discount=SAVE20`;
    render(await CartAddPage());

    expect(screen.getByText(/Filter \(F-1\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeInTheDocument();
    expect(submitCartIntent).not.toHaveBeenCalled();
  });

  it('[CDL-02] shows the invalid-link view for a malformed link', async () => {
    headerValue.current = '/cart/add?items=nope';
    render(await CartAddPage());

    expect(screen.getByRole('heading', { name: 'This cart link is not valid' })).toBeInTheDocument();
    expect(variantsGet).not.toHaveBeenCalled();
  });
});
