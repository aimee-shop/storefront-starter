import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { HeroBanner } from './HeroBanner';
import { HomepageCmsContent } from './HomepageCmsContent';

const { resolveSlot, getStorefrontTheme, getByIds } = vi.hoisted(() => ({
  resolveSlot: vi.fn(),
  getStorefrontTheme: vi.fn(),
  getByIds: vi.fn(),
}));
vi.mock('@/lib/resolve-slot', () => ({ resolveSlot }));
vi.mock('@/lib/store-config', () => ({ getStorefrontTheme }));
vi.mock('@/lib/sdk', () => ({ sdk: { products: { getByIds } } }));
vi.mock('@/components/blocks/BlockPage', () => ({ StorefrontBlockRenderer: () => null }));

it('[STLOAD-15] keeps empty CMS usable with and without optional branding', async () => {
  resolveSlot.mockResolvedValue({ source: 'cms', payload: { kind: 'entry', entry: { blocks: [] } } });
  getStorefrontTheme.mockResolvedValueOnce({ branding: { storeName: 'North', tagline: 'North goods' } });
  const view = render(await HeroBanner());
  expect(screen.getByRole('heading', { name: 'North' })).toBeVisible();
  expect(screen.getByText('North goods')).toBeVisible();
  expect(await HomepageCmsContent()).toBeNull();
  resolveSlot.mockResolvedValue(null);
  getStorefrontTheme.mockResolvedValueOnce({ branding: {} });
  view.rerender(await HeroBanner());
  expect(screen.getByRole('heading', { name: 'Shop' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Shop Now' })).toHaveAttribute('href', '/products');
  expect(screen.queryByText('North goods')).toBeNull();
  expect(await HomepageCmsContent()).toBeNull();
  expect(getByIds).not.toHaveBeenCalled();
});
