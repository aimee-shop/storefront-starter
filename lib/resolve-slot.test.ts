import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, type PublicContentEntry } from '@aimee.shop/sdk';
import { resolveSlot } from './resolve-slot';
import { sdk } from './sdk';

vi.mock('server-only', () => ({}));

const { cachedEntries } = vi.hoisted(() => ({
  cachedEntries: new Map<string, PublicContentEntry>(),
}));

vi.mock('next/cache', () => ({
  unstable_cache: (
    read: (collection: string, slug: string) => Promise<PublicContentEntry>,
    keyParts: string[],
  ) => {
    return async (collection: string, slug: string) => {
      const key = JSON.stringify([...keyParts, collection, slug]);
      const cached = cachedEntries.get(key);
      if (cached !== undefined) return cached;
      const value = await read(collection, slug);
      cachedEntries.set(key, value);
      return value;
    };
  },
}));

vi.mock('./sdk', () => ({
  sdk: { cms: { public: { getContent: vi.fn() } } },
}));

const getContent = vi.mocked(sdk.cms.public.getContent);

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
    cachedEntries.clear();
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

  it('[PBAR-03] does not look up the retired promo slot', async () => {
    await expect(resolveSlot('promo-bar')).resolves.toBeNull();
    expect(getContent).not.toHaveBeenCalled();
  });

  it('keeps homepage misses uncached', async () => {
    const cmsEntry = entry();
    getContent.mockRejectedValueOnce(new NotFoundError('not found'));
    getContent.mockResolvedValueOnce(cmsEntry);

    await expect(resolveSlot('homepage-hero')).resolves.toBeNull();
    await expect(resolveSlot('homepage-hero')).resolves.toMatchObject({
      payload: { entry: cmsEntry },
    });
    expect(getContent).toHaveBeenCalledTimes(2);
  });

  it('falls back on an outage without caching it', async () => {
    const cmsEntry = entry();
    getContent.mockRejectedValueOnce(new Error('service unavailable'));
    getContent.mockResolvedValueOnce(cmsEntry);

    await expect(resolveSlot('homepage-hero')).resolves.toBeNull();
    await expect(resolveSlot('homepage-hero')).resolves.toEqual({
      source: 'cms',
      slotId: 'homepage-hero',
      payload: { kind: 'entry', entry: cmsEntry },
    });
    expect(getContent).toHaveBeenCalledTimes(2);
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
