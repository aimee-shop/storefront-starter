import { createBlockPreviewStatusHandler } from '@aimee.shop/blocks/preview';
import { customBlockComponents } from '@/components/blocks/custom-blocks';
import { config } from '@/lib/config';

/**
 * Block preview status document (CBLK-14): admin reads it before framing the
 * preview page to learn the allowed admin origins and mapped custom: types.
 */
export const GET = createBlockPreviewStatusHandler({
  adminOrigins: config.blockPreviewAdminOrigins,
  components: customBlockComponents,
});
