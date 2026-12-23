'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import type { CtaAddToCartProps } from '@aimee.shop/blocks';
import { useCartStore } from '@/stores/cart-store';
import type { CartIntentLineMessage } from '@/lib/cart-intent/feedback';

type CtaResult =
  | { state: 'added' }
  | { state: 'review' | 'unknown' }
  | { state: 'failed'; message: string; lines: CartIntentLineMessage[] };

/**
 * Host button for a published CMS CTA with the add_to_cart action. A native
 * button so the CMS CTA style class applies as-is. Uses the same server action
 * and cart lock as cart links; the block preview route passes no slot, so
 * preview never renders this and never writes.
 */
export function CtaAddToCartButton({ variantId, quantity, label, className }: CtaAddToCartProps) {
  const hasHydrated = useCartStore((s) => s._hasHydrated);
  const runIntent = useCartStore((s) => s.runIntent);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CtaResult | null>(null);

  async function handleClick() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setResult(null);
    try {
      const feedback = await runIntent({ kind: 'cta', variantId, quantity }, { [variantId]: label });
      setResult(
        feedback.state === 'failed'
          ? { state: 'failed', message: feedback.message, lines: feedback.lines }
          : { state: feedback.state === 'added' ? 'added' : feedback.state }
      );
    } catch (caught) {
      const busy =
        caught instanceof Error && caught.message === 'Cart mutation already in progress';
      setResult({
        state: 'failed',
        message: busy
          ? 'Your cart is updating. Try again in a moment.'
          : 'Something went wrong. Check your cart before trying again.',
        lines: [],
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <button
        type="button"
        className={className}
        onClick={handleClick}
        disabled={!hasHydrated || pending}
        aria-busy={pending}
      >
        {label}
      </button>
      <span role="status" aria-live="polite" className="text-sm">
        {pending ? 'Adding to your cart...' : null}
        {result?.state === 'added' ? (
          <>
            Added to your cart.{' '}
            <Link href="/cart" className="underline">
              View cart
            </Link>
          </>
        ) : null}
        {result?.state === 'review' || result?.state === 'unknown' ? (
          <>
            {result.state === 'review'
              ? 'Some of this could not be added.'
              : 'We could not confirm the add.'}{' '}
            <Link href="/cart" className="underline">
              Review your cart
            </Link>
          </>
        ) : null}
        {result?.state === 'failed' ? (
          <span className="text-destructive">
            {result.lines[0]?.message ?? result.message}
            {result.lines[0]?.href ? (
              <>
                {' '}
                <Link href={result.lines[0].href} className="underline">
                  View product
                </Link>
              </>
            ) : null}
          </span>
        ) : null}
      </span>
    </span>
  );
}
