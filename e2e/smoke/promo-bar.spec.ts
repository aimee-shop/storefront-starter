import { expect, test, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { CACHE_WEBHOOK_SIGNATURE_HEADER } from '@/lib/cache-webhook';
import { FIXTURE } from '../fixtures/ids';
import type { MergedSettings } from '@aimee.shop/sdk';
import { MOCK_API_URL } from '../helpers/mock-api-server';

function observeScripts(page: Page) {
  const urls = new Set<string>();
  page.on('request', (request) => {
    if (request.resourceType() === 'script' && new URL(request.url()).pathname.startsWith('/_next/static/')) {
      urls.add(request.url());
    }
  });
  return urls;
}

test('[PBAR-01] @smoke sends no header promo chunk or markup without a published section', async ({ context, page: absentPage }) => {
  const absentScripts = observeScripts(absentPage);
  const configure = async (data: Partial<MergedSettings>) => {
    const response = await context.request.post(`${MOCK_API_URL}/__e2e/reset`, { data });
    expect(response.ok()).toBe(true);
  };
  try {
    // Checkout is rendered per request and does not load the inline CMS renderer.
    for (const data of [{}, {}, { headerSection: { id: 'empty', blocks: [] } }, { headerSectionUnavailable: true }]) {
      await configure(data);
      await absentPage.goto('/checkout');
      await expect(absentPage.getByRole('banner').getByRole('link', { name: 'Shop' })).toBeVisible();
      await expect(absentPage.getByRole('region', { name: 'Announcements' })).toHaveCount(0);
    }
    expect(absentScripts.size).toBeGreaterThan(0);

    // Positive control: identify which chunk actually delivers the configured bar.
    await configure({
      headerSection: {
        id: 'header-section',
        blocks: [
          { id: 'offer-1', type: 'promo_banner', sortOrder: 0, content: { text: 'First offer' }, settings: { autoplay: false } },
          { id: 'offer-2', type: 'promo_banner', sortOrder: 1, content: { text: 'Second offer' } },
        ],
      },
    });
    const configuredPage = await context.newPage();
    const configuredScripts = observeScripts(configuredPage);
    await configuredPage.goto('/checkout');
    await expect(configuredPage.getByRole('region', { name: 'Announcements' })).toContainText('First offer');
    const scriptSources = await Promise.all([...configuredScripts].map(async (url) => {
      const response = await context.request.get(url);
      expect(response.ok()).toBe(true);
      return { url, source: await response.text() };
    }));
    const promoScripts = scriptSources.filter(({ source }) => source.includes('Next announcement'));
    expect(promoScripts.length).toBeGreaterThan(0);
    for (const { url } of promoScripts) {
      expect(absentScripts).not.toContain(url);
    }
  } finally {
    await configure({});
  }
});

test('[PBAR-01] @smoke keeps the ISR homepage usable after projection failure and cache invalidation', async ({ page }) => {
  const configure = async (headerSectionUnavailable: boolean) => {
    const response = await page.request.post(`${MOCK_API_URL}/__e2e/reset`, { data: { headerSectionUnavailable } });
    expect(response.ok()).toBe(true);
  };
  const invalidateCms = async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const payload = '{}';
    const signature = createHmac('sha256', FIXTURE.cacheWebhookSecret)
      .update(`${timestamp}.${payload}`)
      .digest('hex');
    const response = await page.request.post('/api/revalidate', {
      data: payload,
      headers: { [CACHE_WEBHOOK_SIGNATURE_HEADER]: `t=${timestamp},v1=${signature}` },
    });
    expect(response.ok()).toBe(true);
  };
  await configure(false);
  try {
    expect((await page.goto('/'))?.status()).toBe(200);
    await configure(true);
    await invalidateCms();

    expect((await page.reload())?.status()).toBe(200);
    const header = page.getByRole('banner');
    await expect(header.getByRole('img', { name: 'Updated E2E branding' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Announcements' })).toHaveCount(0);
  } finally {
    await configure(false);
    await invalidateCms();
  }
});
