import { collectBlockProductIds } from '@aimee.shop/blocks';
import type { Block, ProductData } from '@aimee.shop/blocks';
import type { ProductGetByIdsOptions } from '@aimee.shop/sdk';
import { toStorefrontProduct } from './catalog-view';
import { minorUnitsToMajor } from './format';
import { publicStoreId } from './public-config';
import { sdk } from './sdk';

const BATCH_SIZE = 50;
const PRODUCT_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// The generated list DTO omits optional include expansions.
function readPrimaryImage(image: unknown): ProductData['images'] {
  if (!image || typeof image !== 'object' || !('url' in image) || typeof image.url !== 'string') {
    return undefined;
  }
  const alt = 'altText' in image && typeof image.altText === 'string' ? image.altText : undefined;
  return [{ url: image.url, alt }];
}

/**
 * The collector visits nested slots and deduplicates in editorial order.
 * Reject malformed IDs before batching: one invalid UUID rejects the whole
 * request. Never probe for omitted products with a more permissive read.
 * Shared ISR pages use the store default, without reading shopper cookies.
 */
export async function fetchBlockProducts(
  blocks: Block[],
  context: Omit<ProductGetByIdsOptions, 'include'> = {},
): Promise<Record<string, ProductData> | undefined> {
  const ids = collectBlockProductIds(blocks).filter((id) => PRODUCT_ID.test(id));
  if (!ids.length) return undefined;

  const products: Record<string, ProductData> = {};
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    const batch = ids.slice(start, start + BATCH_SIZE);
    const response = await sdk.products.getByIds(batch, {
      ...context,
      include: ['priceRange', 'primaryImage'],
    }).catch(() => null);
    // Leave placeholders for this batch and continue with the next one.
    if (!response) continue;
    for (const item of response.data) {
      if (!batch.includes(item.id) || !item.isEnabled || item.isUnlisted || item.geoRestricted) continue;
      if (publicStoreId && item.storeId !== publicStoreId) continue;

      const { id, name, slug, priceRange } = toStorefrontProduct(item);
      const range = priceRange && Number.isSafeInteger(priceRange.min) && /^[A-Z]{3}$/.test(priceRange.currency)
        ? priceRange : undefined;
      products[id] = {
        id, name, slug,
        price: range && minorUnitsToMajor(range.min, range.currency),
        currency: range?.currency,
        images: readPrimaryImage('primaryImage' in item ? item.primaryImage : undefined),
        excerpt: 'excerpt' in item && typeof item.excerpt === 'string' ? item.excerpt : undefined,
      };
    }
  }
  return products;
}
