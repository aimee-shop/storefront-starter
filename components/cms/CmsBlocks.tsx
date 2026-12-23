import type { Block } from '@aimee.shop/blocks';
import { StorefrontBlockRenderer } from '@/components/blocks/BlockPage';
import { fetchBlockProducts } from '@/lib/block-products';

/** Resolve live content once per tree. Keep the authored structure and client host slots intact. */
export async function CmsBlocks({ blocks }: { blocks: Block[] }) {
  if (!blocks.length) return null;
  const products = await fetchBlockProducts(blocks);
  return <StorefrontBlockRenderer blocks={blocks} products={products} />;
}
