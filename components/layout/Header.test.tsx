import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useMarketPreferenceStore } from '@/stores/market-preference-store';
import { Header } from './Header';
import { StorefrontBlockRenderer } from '@/components/blocks/BlockPage';

vi.mock('./MobileNav', () => ({ MobileNav: () => null }));
vi.mock('./CartIcon', () => ({ CartIcon: () => null }));
vi.mock('./RegionPicker', () => ({ RegionPicker: () => null }));
vi.mock('@/lib/public-config', () => ({ publicStoreId: 'test-store' }));

const initialMarketPreference = useMarketPreferenceStore.getState();
const promoBlocks = ['US', 'CA'].map((country, sortOrder) => ({
  id: country,
  type: 'promo_banner',
  sortOrder,
  content: { text: country },
  settings: { visibility: { countries: [country] } },
}));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useMarketPreferenceStore.setState(initialMarketPreference);
});

it('[PBAR-01] renders navigation with no announcement or promo wrapper when unconfigured', () => {
  render(<Header storeName="Store" />);

  const header = screen.getByRole('banner');
  expect(within(header).getByRole('link', { name: 'Store' })).toBeVisible();
  expect(header.previousElementSibling).toBeNull();
  expect(screen.queryByRole('region', { name: 'Announcements' })).not.toBeInTheDocument();
});

it('[PBAR-05] mounts the shared bar above navigation for the resolved country', async () => {
  useMarketPreferenceStore.setState({ _hasHydrated: true, countryCode: 'CA' });
  render(<Header promo={{ blocks: promoBlocks }} />);

  const bar = await screen.findByRole('region', { name: 'Announcements' });
  expect(within(bar).getByText('CA')).toBeVisible();
  expect(within(bar).queryByText('US')).not.toBeInTheDocument();
  expect(bar.nextElementSibling).toBe(screen.getByRole('banner'));
});

it('[PBAR-05] resolves the browser country and shares in-memory dismissal with inline when storage is blocked', async () => {
  useMarketPreferenceStore.setState({ _hasHydrated: false, countryCode: null, marketId: null });
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Storage denied', 'SecurityError');
  });
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-CA');

  const blocks = [
    { ...promoBlocks[0], id: 'us' },
    {
      ...promoBlocks[1],
      id: '01000000-0000-4000-8000-000000000002',
      settings: { ...promoBlocks[1].settings, dismissible: true },
    },
  ];
  const { rerender } = render(
    <>
      <Header promo={{ blocks, storeId: 'test-store' }} />
      <StorefrontBlockRenderer blocks={[blocks[1]]} />
    </>,
  );

  const bar = await screen.findByRole('region', { name: 'Announcements' });
  expect(within(bar).getByText('CA')).toBeVisible();
  expect(within(bar).queryByText('US')).not.toBeInTheDocument();
  expect(screen.getAllByText('CA')).toHaveLength(2);
  await userEvent.click(within(bar).getByRole('button', { name: 'Dismiss announcement' }));
  expect(screen.queryByText('CA')).not.toBeInTheDocument();

  rerender(<Header promo={{ blocks, storeId: 'different-store' }} />);
  expect(await screen.findByText('CA')).toBeVisible();
});

it('[PBAR-05] advances in editor order by keyboard and tracks one canonical link activation', async () => {
  const blocks = [
    {
      id: 'first', type: 'promo_banner', sortOrder: 0,
      content: { text: 'First offer', link: { url: '#offer' }, clickId: 'first-offer' },
      settings: { autoplay: false },
    },
    {
      id: 'second', type: 'promo_banner', sortOrder: 1,
      content: { text: 'Second offer' },
    },
  ];
  const dataLayer: unknown[] = [];
  vi.stubGlobal('dataLayer', dataLayer);
  render(<Header promo={{ blocks, storeId: 'test-store' }} />);

  const bar = await screen.findByRole('region', { name: 'Announcements' });
  const link = within(bar).getByRole('link', { name: 'First offer' });
  expect(link).toHaveAttribute('id', 'first-offer');
  expect(within(bar).queryByText('Second offer')).not.toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(link);
  expect(dataLayer).toEqual([
    { ecommerce: null },
    {
      event: 'select_promotion',
      ecommerce: { creative_slot: 'promo_bar', promotion_name: 'First offer', promotion_id: 'first-offer' },
    },
  ]);

  const next = within(bar).getByRole('button', { name: 'Next announcement' });
  expect(within(bar).getAllByRole('button')).toHaveLength(2);
  next.focus();
  await user.keyboard('{Enter}');
  expect(within(bar).getByText('Second offer', { selector: 'p' })).toBeVisible();
  expect(within(bar).queryByText('First offer')).not.toBeInTheDocument();
});
