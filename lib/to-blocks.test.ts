import { describe, it, expect } from 'vitest';
import { toBlocks } from './to-blocks';

describe('toBlocks', () => {
  it('maps well-formed CMS blocks and skips junk', () => {
    const blocks = toBlocks([
      { type: 'heading', content: { text: 'Size Guide' }, sortOrder: 1 },
      { type: 'text' },
      null,
      'nope',
    ]);
    expect(blocks).toEqual([
      {
        id: 'cms-block-0',
        type: 'heading',
        sortOrder: 1,
        content: { text: 'Size Guide' },
        settings: undefined,
      },
    ]);
  });

  it('returns empty for non-arrays', () => {
    expect(toBlocks(undefined)).toEqual([]);
    expect(toBlocks({})).toEqual([]);
  });
});
