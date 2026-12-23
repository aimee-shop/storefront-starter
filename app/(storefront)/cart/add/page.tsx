import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { ValidationError, parseCartDeepLink, type CartIntent } from '@aimee.shop/sdk/storefront';
import { CART_INTENT_TARGET_HEADER } from '@/lib/cart-intent/target';
import { config } from '@/lib/config';
import { sdk } from '@/lib/sdk';
import { buttonVariants } from '@/components/ui/button';
import { ConfirmCartIntent, type ConfirmCartIntentLine } from './ConfirmCartIntent';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Add to cart',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

/**
 * Display name for a confirmation line. A scoped read for the label only: it
 * never decides eligibility; the server action checks every line again.
 */
async function lineLabel(variantId: string): Promise<string | undefined> {
  try {
    const variant = await sdk.variants.get(variantId);
    if (variant.storeId !== config.storeId || !variant.isEnabled || variant.deletedAt) {
      return undefined;
    }
    const product = await sdk.products.get(variant.productId);
    if (product.storeId !== config.storeId) return undefined;
    return variant.sku ? `${product.name} (${variant.sku})` : product.name;
  } catch {
    return undefined;
  }
}

/**
 * Cart deep link confirmation (`/cart/add?items=...`). GET and HEAD, including
 * prefetch, link previews and crawlers, only parse and read: no cart is
 * created or changed and no analytics event fires. The shopper's Add button
 * posts the raw link to the server action, which parses it again.
 */
export default async function CartAddPage() {
  const target = (await headers()).get(CART_INTENT_TARGET_HEADER);
  let intent: CartIntent | null = null;
  if (target) {
    try {
      intent = parseCartDeepLink(target);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
    }
  }

  if (!target || !intent) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-2xl font-semibold">This cart link is not valid</h1>
        <p className="mt-3 text-muted-foreground">
          The link may be incomplete or out of date. Nothing was added to your cart.
        </p>
        <Link href="/products" className={buttonVariants({ className: 'mt-6' })}>
          Browse products
        </Link>
      </div>
    );
  }

  const labels = await Promise.all(intent.items.map((item) => lineLabel(item.variantId)));
  const lines: ConfirmCartIntentLine[] = intent.items.map((item, index) => ({
    variantId: item.variantId,
    quantity: item.quantity,
    label: labels[index],
  }));

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Add to your cart</h1>
      <ConfirmCartIntent
        target={target}
        lines={lines}
        discount={intent.discount}
        destination={intent.destination ?? 'cart'}
      />
    </div>
  );
}
