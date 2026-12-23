'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import type { CartIntentLineMessage } from '@/lib/cart-intent/feedback';
import { useCartStore } from '@/stores/cart-store';
import { Button } from '@/components/ui/button';

export interface ConfirmCartIntentLine {
  variantId: string;
  quantity: number;
  label?: string;
}

interface ConfirmCartIntentProps {
  /** The raw `/cart/add` path and query; the server action parses it again. */
  target: string;
  lines: ConfirmCartIntentLine[];
  discount?: string;
  destination: 'cart' | 'checkout';
}

/**
 * The only way a cart link changes the cart: a deliberate click after
 * hydration. One submission at a time; a lost or unknown response is never
 * resubmitted, the shopper goes to the cart to review instead.
 */
export function ConfirmCartIntent({ target, lines, discount, destination }: ConfirmCartIntentProps) {
  const router = useRouter();
  const hasHydrated = useCartStore((s) => s._hasHydrated);
  const isLoading = useCartStore((s) => s.isLoading);
  const runIntent = useCartStore((s) => s.runIntent);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; lines: CartIntentLineMessage[] } | null>(
    null
  );

  const labels = Object.fromEntries(
    lines.flatMap((line) => (line.label ? [[line.variantId, line.label]] : []))
  );

  async function handleAdd() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const feedback = await runIntent({ kind: 'link', target }, labels);
      if (feedback.state === 'added') {
        router.replace(feedback.destination === 'checkout' ? '/checkout' : '/cart');
        return;
      }
      if (feedback.state === 'review' || feedback.state === 'unknown') {
        router.replace('/cart');
        return;
      }
      setError({ message: feedback.message, lines: feedback.lines });
      inFlight.current = false;
      setPending(false);
    } catch (caught) {
      // Another cart write was running; nothing was sent for this click.
      if (caught instanceof Error && caught.message === 'Cart mutation already in progress') {
        setError({ message: 'Your cart is updating. Try again in a moment.', lines: [] });
      } else {
        setError({ message: 'Something went wrong. Check your cart before trying again.', lines: [] });
      }
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <ul className="divide-y rounded-lg border">
        {lines.map((line) => (
          <li key={line.variantId} className="flex items-center justify-between gap-4 p-4">
            <span className="min-w-0 break-words">{line.label ?? 'Item'}</span>
            <span className="shrink-0 text-muted-foreground">Qty {line.quantity}</span>
          </li>
        ))}
      </ul>
      {discount ? (
        <p className="text-sm text-muted-foreground">
          Promo code <span className="font-medium text-foreground">{discount}</span> will be applied
          if every item is added.
        </p>
      ) : null}
      <div role="status" aria-live="polite" className="text-sm">
        {pending ? 'Adding to your cart...' : null}
        {error ? (
          <div className="space-y-2 text-destructive">
            <p>{error.message}</p>
            {error.lines.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5">
                {error.lines.map((line) => (
                  <li key={line.variantId}>
                    {line.message}{' '}
                    {line.href ? (
                      <Link href={line.href} className="underline">
                        View product
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <Link href="/cart" className="inline-block underline">
              Go to your cart
            </Link>
          </div>
        ) : null}
      </div>
      <Button
        type="button"
        size="lg"
        className="w-full sm:w-auto"
        onClick={handleAdd}
        disabled={!hasHydrated || pending || isLoading}
        aria-busy={pending}
      >
        {pending ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> : null}
        {destination === 'checkout' ? 'Add and check out' : 'Add to cart'}
      </Button>
    </div>
  );
}
