// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCachedPublicContent } from '@/lib/cms-content';
import { PromoBar } from './PromoBar';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock('@/lib/cms-content', () => ({ getCachedPublicContent: vi.fn() }));

const getContent = vi.mocked(getCachedPublicContent);

afterEach(cleanup);

describe('PromoBar', () => {
  it('[CMSM-15] reads only promo-bar/default and renders nothing on a miss', async () => {
    getContent.mockRejectedValue(new Error('not found'));

    const { container } = render(await PromoBar());

    expect(container.innerHTML).toBe('');
    expect(getContent.mock.calls).toEqual([['promo-bar', 'default']]);
  });
});
