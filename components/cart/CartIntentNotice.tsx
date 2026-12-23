'use client';

import Link from 'next/link';
import { X } from 'lucide-react';
import { useCartStore } from '@/stores/cart-store';
import { Button } from '@/components/ui/button';

/** What a cart link or CTA could not do (skipped lines, refused promo, unknown outcome). */
export function CartIntentNotice() {
  const notice = useCartStore((s) => s.notice);
  const setNotice = useCartStore((s) => s.setNotice);
  if (!notice) return null;
  return (
    <div
      role="status"
      className="mt-4 flex items-start justify-between gap-3 rounded-lg border bg-muted px-3 py-2 text-sm"
    >
      <div className="space-y-1">
        <p>{notice.title}</p>
        {notice.lines.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {notice.lines.map((line) => (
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
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 shrink-0"
        onClick={() => setNotice(null)}
        aria-label="Dismiss message"
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
