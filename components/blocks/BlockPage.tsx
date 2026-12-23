'use client';

import { BlockRenderer } from '@aimee.shop/blocks';
import type { BlockRendererProps } from '@aimee.shop/blocks';
import { publicStoreId } from '@/lib/public-config';
import { useShopperCountry } from '@/lib/use-shopper-country';
import { customBlockComponents } from '@/components/blocks/custom-blocks';
import { CtaAddToCartButton } from '@/components/blocks/CtaAddToCartButton';

/**
 * Client wrapper for @aimee.shop/blocks BlockRenderer.
 *
 * The blocks library includes client components (Gallery, Accordion, Tabs)
 * that use React hooks. To import it from Server Components, we need this
 * thin 'use client' boundary. Server Components fetch the data, then pass
 * blocks/products to this component for rendering.
 *
 * Supplies the ctaAddToCart host slot, so published CTAs with the
 * add_to_cart action render a working button at any nesting depth.
 */
export function StorefrontBlockRenderer(props: BlockRendererProps) {
  const country = useShopperCountry();
  return (
    <BlockRenderer
      {...props}
      components={customBlockComponents}
      ctaAddToCart={CtaAddToCartButton}
      country={country}
      storeId={publicStoreId}
    />
  );
}
