import 'server-only';

import type { PublicContentEntry } from '@aimee.shop/sdk';
import { getCachedPublicContent } from './cms-content';
import { SLOT_MAP, type SlotId } from './slot-map';

export type ResolvedSlot = {
  source: 'cms';
  slotId: SlotId;
  payload: { kind: 'entry'; entry: PublicContentEntry };
};

function isSlotId(value: string): value is SlotId {
  return Object.prototype.hasOwnProperty.call(SLOT_MAP, value);
}

/**
 * CMS-only slot fallthrough. Caller supplies the template React
 * node. Miss / outage / unknown slotId / cmsFallback none -> null.
 */
export async function resolveSlot(
  slotId: string,
): Promise<ResolvedSlot | null> {
  if (!isSlotId(slotId)) {
    return null;
  }

  const fallback = SLOT_MAP[slotId].cmsFallback;
  if (fallback.kind === 'none') {
    return null;
  }

  try {
    const entry = await getCachedPublicContent(
      fallback.collection,
      fallback.slug,
    );
    return { source: 'cms', slotId, payload: { kind: 'entry', entry } };
  } catch {
    // Intentional slot fallback (storefront-content-architecture.md):
    // miss / outage -- caller uses template or hides.
    return null;
  }
}
