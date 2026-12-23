import { describe, it, expect } from 'vitest';
import {
  SLOT_IDS,
  SLOT_MAP,
  slotEntrySource,
  type SlotId,
} from './slot-map';

const EXPECTED_IDS: SlotId[] = [
  'homepage-hero',
  'homepage-featured',
  'homepage-values',
  'homepage-content',
  'homepage-newsletter',
  'pdp-content',
  'pdp-cross-sell',
  'pdp-reviews',
];

describe('SLOT_MAP', () => {
  it('locks the eight remaining slotIds from the content architecture', () => {
    expect([...SLOT_IDS].sort()).toEqual([...EXPECTED_IDS].sort());
    expect(new Set(SLOT_IDS).size).toBe(8);
  });

  it('matches live CMS fetches for entry-backed slots', () => {
    expect(slotEntrySource('homepage-hero')).toEqual({
      collection: 'page',
      slug: 'homepage-hero',
    });
    expect(slotEntrySource('homepage-content')).toEqual({
      collection: 'page',
      slug: 'homepage',
    });
  });

  it('skips CMS for catalog and template-only slots', () => {
    const noneIds: SlotId[] = [
      'homepage-featured',
      'homepage-values',
      'homepage-newsletter',
      'pdp-content',
      'pdp-cross-sell',
      'pdp-reviews',
    ];
    for (const id of noneIds) {
      expect(SLOT_MAP[id].cmsFallback).toEqual({ kind: 'none' });
      expect(SLOT_MAP[id].payload).toBe('none');
    }
  });
});
