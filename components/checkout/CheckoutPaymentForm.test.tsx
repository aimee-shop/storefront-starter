import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CheckoutPaymentForm, type ConfirmPaymentFn } from './CheckoutPaymentForm';

const stripe = vi.hoisted(() => ({ confirmCardPayment: vi.fn() }));
const card = vi.hoisted(() => vi.fn(() => null));
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: () => Promise.resolve(stripe) }));
vi.mock('@stripe/react-stripe-js', () => ({
  Elements: ({ children }: { children: React.ReactNode }) => children,
  useStripe: () => stripe,
  useElements: () => ({ getElement: () => 'card-element' }),
  CardElement: card,
}));
vi.mock('@/stores/checkout-store', () => ({
  useCheckoutStore: (selector: (s: unknown) => unknown) =>
    selector({
      session: { billingAddress: { country: 'US', state: 'ME', zip: '04101' } },
    }),
}));

it('[CHKOUT-24] confirms Stripe with the existing postal code', async () => {
  const ready = vi.fn<(confirm: ConfirmPaymentFn | null) => void>();
  stripe.confirmCardPayment.mockResolvedValue({
    paymentIntent: { id: 'pi_1', status: 'succeeded' },
  });
  render(<CheckoutPaymentForm publishableKey="pk_test_x" onReady={ready} />);
  const confirm = ready.mock.calls[0][0];
  await confirm?.('secret');
  expect(stripe.confirmCardPayment).toHaveBeenCalledWith('secret', {
    payment_method: {
      card: 'card-element',
      billing_details: { address: { country: 'US', state: 'ME', postal_code: '04101' } },
    },
  });
});

it('[CHKOUT-25] hides the duplicate postal field on the card', () => {
  render(<CheckoutPaymentForm publishableKey="pk_test_x" />);
  expect(card.mock.calls[0]).toContainEqual(
    expect.objectContaining({
      options: expect.objectContaining({ hidePostalCode: true }),
    })
  );
});
