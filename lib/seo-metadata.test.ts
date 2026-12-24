import { describe, expect, it } from 'vitest';
import { cmsSeoMetadata, noindexMetadata } from './seo-metadata';

describe('search settings on a page head', () => {
  it('[STSEO-01] sends noindex for a hidden record only', () => {
    expect(noindexMetadata(true)).toEqual({ robots: { index: false } });
    expect(noindexMetadata(false)).toEqual({});
  });

  it('[STSEO-04] uses the canonical set in admin, else the page path', () => {
    const seo = { title: null, description: null, keywords: [], isNoindex: false };
    const set = 'https://other.example/original';

    expect(cmsSeoMetadata({ ...seo, canonicalUrl: set }, '/blog/a').alternates?.canonical).toBe(set);
    expect(cmsSeoMetadata({ ...seo, canonicalUrl: null }, '/blog/a').alternates?.canonical).toBe(
      '/blog/a',
    );
  });
});
