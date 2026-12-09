/**
 * Locked v1 storefront slot map.
 *
 * Slot definitions seeded on the platform use these slotIds. Do not invent a
 * second list.
 *
 * Runtime helper: lib/resolve-slot.ts (CMS-only for now).
 */

export const SLOT_SURFACES = ['chrome', 'homepage', 'pdp'] as const;
export type SlotSurface = (typeof SLOT_SURFACES)[number];

export const SLOT_CONTENT_CLASSES = [
  'chrome',
  'editorial',
  'catalog',
  'ugc',
] as const;
export type SlotContentClass = (typeof SLOT_CONTENT_CLASSES)[number];

export const SLOT_PAYLOADS = ['blocks', 'fields', 'none'] as const;
export type SlotPayload = (typeof SLOT_PAYLOADS)[number];

export type CmsFallback =
  | { kind: 'none' }
  | { kind: 'entry'; collection: string; slug: string };

export type SlotDefinitionSeed = {
  slotId: string;
  surface: SlotSurface;
  contentClass: SlotContentClass;
  payload: SlotPayload;
  cmsFallback: CmsFallback;
};

export const SLOT_MAP = {
  'promo-bar': {
    slotId: 'promo-bar',
    surface: 'chrome',
    contentClass: 'chrome',
    payload: 'fields',
    cmsFallback: { kind: 'entry', collection: 'promo-bar', slug: 'default' },
  },
  'homepage-hero': {
    slotId: 'homepage-hero',
    surface: 'homepage',
    contentClass: 'editorial',
    payload: 'blocks',
    cmsFallback: { kind: 'entry', collection: 'page', slug: 'homepage-hero' },
  },
  'homepage-featured': {
    slotId: 'homepage-featured',
    surface: 'homepage',
    contentClass: 'catalog',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
  'homepage-values': {
    slotId: 'homepage-values',
    surface: 'homepage',
    contentClass: 'editorial',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
  'homepage-content': {
    slotId: 'homepage-content',
    surface: 'homepage',
    contentClass: 'editorial',
    payload: 'blocks',
    cmsFallback: { kind: 'entry', collection: 'page', slug: 'homepage' },
  },
  'homepage-newsletter': {
    slotId: 'homepage-newsletter',
    surface: 'homepage',
    contentClass: 'editorial',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
  'pdp-content': {
    slotId: 'pdp-content',
    surface: 'pdp',
    contentClass: 'editorial',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
  'pdp-cross-sell': {
    slotId: 'pdp-cross-sell',
    surface: 'pdp',
    contentClass: 'catalog',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
  'pdp-reviews': {
    slotId: 'pdp-reviews',
    surface: 'pdp',
    contentClass: 'ugc',
    payload: 'none',
    cmsFallback: { kind: 'none' },
  },
} as const satisfies Record<string, SlotDefinitionSeed>;

export type SlotId = keyof typeof SLOT_MAP;

export const SLOT_IDS = Object.keys(SLOT_MAP) as SlotId[];

export function slotEntrySource(
  slotId: SlotId,
): { collection: string; slug: string } {
  const fallback = SLOT_MAP[slotId].cmsFallback;
  if (fallback.kind !== 'entry') {
    throw new Error(`slot ${slotId} has no entry CMS fallback`);
  }
  return { collection: fallback.collection, slug: fallback.slug };
}
