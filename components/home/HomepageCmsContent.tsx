import { resolveSlot } from '@/lib/resolve-slot';
import { CmsBlocks } from '@/components/cms/CmsBlocks';
import type { Block } from '@aimee.shop/blocks';
import { toBlocks } from '@/lib/to-blocks';

export async function HomepageCmsContent() {
  const resolved = await resolveSlot('homepage-content');
  let blocks: Block[] | null = null;
  if (resolved?.source === 'cms' && resolved.payload.kind === 'entry') {
    blocks = toBlocks(resolved.payload.entry.blocks);
  }

  if (!blocks?.length) {
    return null;
  }

  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-storefront px-4 sm:px-6 lg:px-8">
        <CmsBlocks blocks={blocks} />
      </div>
    </section>
  );
}
