import type { BlockRendererProps } from '@aimee.shop/blocks';

export type CustomBlockComponents = NonNullable<BlockRendererProps['components']>;

/**
 * Storefront components for registered `custom:` block types, keyed by the
 * exact type name (for example `'custom:countdown': Countdown`). Deploy the
 * component before publishing its definition to the store; an unmapped type
 * renders nothing. StorefrontBlockRenderer, the block preview page and its
 * status route all read this map. The template registers none.
 */
export const customBlockComponents: CustomBlockComponents = {};
