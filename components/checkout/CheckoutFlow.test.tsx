import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CheckoutSession } from '@aimee.shop/sdk';
import { CART_ID, makeIntentCart, PRODUCT_ID, VARIANT_A } from '@/test/cart-fixtures';

const checkout = vi.hoisted(() => ({
  update: vi.fn(),
  updateBillingAddress: vi.fn(),
  updateShippingAddress: vi.fn(),
  getShippingRates: vi.fn(),
  calculateTotals: vi.fn(),
  get: vi.fn(),
}));

vi.mock('next/dynamic', () => ({
  default: () =>
    function MockPaymentStep() {
      return <div data-testid="payment-step" />;
    },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/app/(storefront)/checkout/actions', () => ({}));
vi.mock('@/lib/storefront-client', () => ({
  getStorefront: () => ({ checkout }),
}));

import { CheckoutFlow } from '@/components/checkout/CheckoutFlow';
import { useCartStore } from '@/stores/cart-store';
import { useCheckoutStore } from '@/stores/checkout-store';

const digitalSession: CheckoutSession = {
  id: 'chk-1',
  tenantId: 'tenant',
  storeId: 'store',
  cartId: CART_ID,
  status: 'open',
  workflowState: 'cart_review',
  revision: 1,
  useShippingAsBilling: false,
  requiresShipping: false,
  subtotal: '2000',
  discountTotal: '0',
  taxTotal: '0',
  shippingTotal: '0',
  shippingDiscountTotal: '0',
  discountedShippingTotal: '0',
  total: '2000',
  currency: 'USD',
  validationErrors: [],
  expiresAt: '2027-01-01T00:00:00.000Z',
  lastActivityAt: '2026-12-01T00:00:00.000Z',
  locale: 'en-US',
  countryCode: 'US',
  channel: 'web',
  metadata: {},
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function seed(session: CheckoutSession) {
  useCartStore.setState({
    _hasHydrated: true,
    cartId: CART_ID,
    cart: makeIntentCart({
      items: [
        {
          id: 'line-1',
          productId: PRODUCT_ID,
          productVariantId: VARIANT_A,
          storeId: 'store',
          sku: 'EBOOK-1',
          productName: 'E-book',
          title: 'E-book',
          quantity: 1,
          unitPrice: '2000',
          subtotal: '2000',
          requiresShipping: false,
        },
      ],
    }),
  });
  useCheckoutStore.setState({
    ...useCheckoutStore.getInitialState(),
    checkoutId: session.id,
    session,
  });
}

describe('CheckoutFlow with a digital-only cart', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('[CHKOUT-01] goes from contact and billing address straight to payment', async () => {
    const user = userEvent.setup();
    seed(digitalSession);
    checkout.updateBillingAddress.mockResolvedValue({
      ...digitalSession,
      workflowState: 'payment_setup',
      taxTotal: '165',
      total: '2165',
    });

    render(<CheckoutFlow />);

    expect(screen.getByRole('heading', { name: 'Contact and billing' })).toBeVisible();
    const steps = screen.getByRole('navigation', { name: 'Checkout progress' });
    expect(within(steps).queryByText('Shipping')).toBeNull();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    expect(screen.queryByLabelText('First name')).toBeNull();
    expect(screen.queryByLabelText('Last name')).toBeNull();
    expect(screen.queryByLabelText('Address')).toBeNull();
    expect(screen.queryByLabelText('City')).toBeNull();
    expect(screen.queryByLabelText('State / province')).toBeNull();
    await user.type(screen.getByLabelText('Postal code'), '78701');
    await user.click(screen.getByRole('button', { name: 'Continue to payment' }));

    expect(await screen.findByTestId('payment-step')).toBeVisible();
    expect(checkout.update).toHaveBeenCalledWith('chk-1', { email: 'ada@example.com' });
    expect(checkout.updateBillingAddress).toHaveBeenCalledWith(
      'chk-1',
      expect.not.objectContaining({ useForBilling: expect.anything() })
    );
    expect(checkout.updateBillingAddress).toHaveBeenCalledWith('chk-1', {
      email: 'ada@example.com',
      country: 'US',
      zip: '78701',
    });
    expect(checkout.updateShippingAddress).not.toHaveBeenCalled();
    expect(checkout.getShippingRates).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Order summary' })).toBeVisible();
    expect(screen.queryByText('Shipping')).toBeNull();
  });

  it('[CHKOUT-25] requests state only for STATE_REQUIRED and resubmits the same ZIP', async () => {
    const user = userEvent.setup();
    seed(digitalSession);
    checkout.updateBillingAddress
      .mockRejectedValueOnce({ code: 'STATE_REQUIRED' })
      .mockResolvedValueOnce({ ...digitalSession, workflowState: 'payment_setup' });
    render(<CheckoutFlow />);
    expect(screen.queryByLabelText('State / province')).toBeNull();
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Postal code'), '42223');
    await user.click(screen.getByRole('button', { name: 'Continue to payment' }));
    await user.selectOptions(await screen.findByLabelText('State / province'), 'TN');
    await user.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByTestId('payment-step')).toBeVisible();
    expect(checkout.updateBillingAddress).toHaveBeenLastCalledWith('chk-1', {
      email: 'ada@example.com',
      country: 'US',
      zip: '42223',
      state: 'TN',
    });
  });

  it('[CHKOUT-25] accepts email and country when the country has no postal codes', async () => {
    const user = userEvent.setup();
    seed(digitalSession);
    checkout.updateBillingAddress.mockResolvedValueOnce({
      ...digitalSession,
      workflowState: 'payment_setup',
    });
    render(<CheckoutFlow />);
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.selectOptions(screen.getByLabelText('Country'), 'HK');
    await user.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByTestId('payment-step')).toBeVisible();
    expect(checkout.updateBillingAddress).toHaveBeenCalledWith('chk-1', {
      email: 'ada@example.com',
      country: 'HK',
    });
  });

  it('[CHKOUT-25] locks the submitted address and keeps service errors private', async () => {
    const user = userEvent.setup();
    seed(digitalSession);
    const pending = Promise.withResolvers<never>();
    checkout.updateBillingAddress.mockReturnValueOnce(pending.promise);
    render(<CheckoutFlow />);
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Postal code'), '42223');
    await user.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(screen.getByLabelText('Country')).toBeDisabled();
    expect(screen.getByLabelText('Postal code')).toBeDisabled();
    pending.reject(new Error('internal gateway failure'));
    expect(await screen.findByRole('alert')).toHaveTextContent('try again');
    expect(screen.queryByText(/internal gateway/)).toBeNull();
    expect(screen.getByLabelText('Country')).toBeEnabled();
  });

  it('[CHKOUT-23] collects full shipping and billing when a physical item joins', async () => {
    const user = userEvent.setup();
    const session: CheckoutSession = {
      ...digitalSession,
      billingAddress: { country: 'US', state: 'TX', zip: '78701' },
      workflowState: 'payment_setup',
    };
    seed(session);
    const cart = useCartStore.getState().cart;
    if (!cart) throw new Error('Missing checkout fixture');
    useCartStore.setState({
      cart: {
        ...cart,
        items: [...cart.items, { ...cart.items[0], id: 'line-2', requiresShipping: true }],
      },
    });
    const refreshed = { ...session, revision: 2, requiresShipping: true };
    checkout.calculateTotals.mockResolvedValue(refreshed);
    checkout.get.mockResolvedValue({ ...refreshed, workflowState: 'address_collection' });
    checkout.updateShippingAddress.mockResolvedValue({ ...refreshed, workflowState: 'shipping_selection' });
    checkout.getShippingRates.mockResolvedValue([]);
    render(<CheckoutFlow />);
    await user.type(await screen.findByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Address'), '101 Main St');
    await user.type(screen.getByLabelText('City'), 'Austin');
    await user.selectOptions(screen.getByLabelText('State / province'), 'TX');
    await user.type(screen.getByLabelText(/Postal code/), '78701');
    await user.click(screen.getByRole('button', { name: 'Continue to shipping' }));
    expect(checkout.updateShippingAddress).toHaveBeenCalledWith(
      'chk-1',
      expect.objectContaining({ address1: '101 Main St', useForBilling: true })
    );
  });

  it('re-reads the session when the cart stopped shipping mid-checkout', async () => {
    seed({
      ...digitalSession,
      requiresShipping: true,
      workflowState: 'shipping_selection',
    });
    checkout.getShippingRates.mockRejectedValue(new Error('SHIPPING_NOT_REQUIRED'));
    checkout.calculateTotals.mockResolvedValue({ ...digitalSession, revision: 2 });
    checkout.get.mockResolvedValue({
      ...digitalSession,
      revision: 2,
      workflowState: 'payment_setup',
    });

    render(<CheckoutFlow />);

    expect(await screen.findByTestId('payment-step')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Shipping method' })).toBeNull();
  });
});
