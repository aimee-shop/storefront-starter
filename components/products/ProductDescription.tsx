import { StorefrontBlockRenderer } from '@/components/blocks/BlockPage';

/** Admin saves rich text; the blocks `text` renderer sanitizes it. */
export function ProductDescription({ html }: { html: string }) {
  return (
    <StorefrontBlockRenderer
      blocks={[
        { id: 'product-description', type: 'text', sortOrder: 0, content: { html } },
      ]}
    />
  );
}
