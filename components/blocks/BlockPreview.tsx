'use client';

import { BlockPreviewFrame } from '@aimee.shop/blocks';
import { customBlockComponents } from '@/components/blocks/custom-blocks';

/**
 * Client wrapper for the admin custom block preview: the component map cannot
 * cross the RSC boundary, so it is passed to BlockPreviewFrame here.
 */
export function BlockPreview({ adminOrigins }: { adminOrigins: string[] }) {
  return <BlockPreviewFrame adminOrigins={adminOrigins} components={customBlockComponents} />;
}
