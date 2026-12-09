import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicContentEntry } from '@aimee.shop/sdk';
import { getCachedPublicContent } from './cms-content';
import { resolveSlot } from './resolve-slot';

vi.mock('server-only', () => ({}));

vi.mock('./cms-content', () => ({
  getCachedPublicContent: vi.fn(),
}));

const getContent = vi.mocked(getCachedPublicContent);

function entry(overrides: Partial<PublicContentEntry> = {}): PublicContentEntry {
  return {
    id: 'entry-1',
    slug: 'homepage-hero',
    title: 'Hero',
    excerpt: null,
    featuredImageUrl: null,
    featuredImageAlt: null,
    author: null,
    authorProfile: null,
    parentId: null,
    path: [],
    level: 0,
    sortOrder: 0,
    publishedAt: null,
    contentTypeKey: null,
    contentTypeVersion: null,
    fields: {},
    seo: {
      title: null,
      description: null,
      keywords: [],
      canonicalUrl: null,
      isNoindex: false,
    },
    tags: [],
    countries: [],
    appearance: { background: null, textColor: null },
    collection: { name: 'Slots', slug: 'slots', urlPrefix: null },
    blocks: [{ type: 'heading', content: { text: 'Hi' }, sortOrder: 0 }],
    ...overrides,
  };
}

describe('resolveSlot', () => {
  beforeEach(() => {
    getContent.mockReset();
  });

  it('returns a CMS entry hit for homepage-hero', async () => {
    const cmsEntry = entry();
    getContent.mockResolvedValue(cmsEntry);

    const resolved = await resolveSlot('homepage-hero');

    expect(getContent).toHaveBeenCalledWith('page', 'homepage-hero');
    expect(resolved).toEqual({
      source: 'cms',
      slotId: 'homepage-hero',
      payload: { kind: 'entry', entry: cmsEntry },
    });
  });

  it('returns null when the CMS fetch fails', async () => {
    getContent.mockRejectedValue(new Error('not found'));

    await expect(resolveSlot('homepage-hero')).resolves.toBeNull();
  });

  it('returns null for an unknown slotId without calling CMS', async () => {
    await expect(resolveSlot('not-a-slot')).resolves.toBeNull();
    expect(getContent).not.toHaveBeenCalled();
  });

  it('skips CMS for cmsFallback none slots', async () => {
    await expect(resolveSlot('homepage-featured')).resolves.toBeNull();
    expect(getContent).not.toHaveBeenCalled();
  });
});
