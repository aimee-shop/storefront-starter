import { expect, test } from '@playwright/test';
import { FIXTURE } from '../fixtures/ids';
import { MOCK_API_URL } from '../helpers/mock-api-server';

test('[STLOAD-15] @smoke renders CMS products and keyboard navigation on desktop and mobile', async ({ page }) => {
  const reset = async (data: object) => {
    const response = await page.request.post(`${MOCK_API_URL}/__e2e/reset`, { data });
    expect(response.ok()).toBe(true);
  };
  try {
    await reset({
      themeSettings: {
        branding: { storeName: FIXTURE.storeName },
        colors: { headerBackground: '#112233' },
        layout: { maxWidth: '64rem' },
      },
      headerMenu: [{
        label: 'Browse catalog', countries: [], children: [], opensInNewTab: false,
        target: { type: 'internal_path', path: '/products' },
      }],
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/blog/catalog-example');
    const header = page.getByRole('banner');
    const main = page.getByRole('main');
    await expect(main.getByText('Catalog sample')).toBeVisible();
    await expect(main.getByText('$12.34')).toBeVisible();
    await expect(main.getByText('Product unavailable')).toBeVisible();
    await expect(header).toHaveCSS('background-color', 'rgb(17, 34, 51)');
    await expect(header).toHaveCSS('color', 'rgb(255, 255, 255)');
    const region = header.getByRole('button', { name: 'Select shopping region' });
    await expect(region).toBeVisible();
    // The outlined button has a light background, even on a dark header.
    await expect(region).not.toHaveCSS('color', 'rgb(255, 255, 255)');
    const link = header.getByRole('link', { name: 'Browse catalog' });
    await expect(link).toHaveAttribute('href', '/products');
    await expect(link).toBeVisible();
    const opener = page.getByRole('button', { name: 'Open menu' });
    await expect(opener).toBeHidden();

    await page.setViewportSize({ width: 360, height: 740 });
    await expect(link).toBeHidden();
    await expect(opener).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await opener.press('Enter');
    const sheet = page.getByRole('dialog', { name: FIXTURE.storeName });
    await expect(sheet.getByRole('link', { name: 'Browse catalog' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await opener.press('Enter');
    await sheet.getByRole('link', { name: 'Browse catalog' }).press('Enter');
    await expect(page).toHaveURL(/\/products$/);
    await expect(sheet).toBeHidden();
  } finally {
    await reset({});
  }
});

test('[STLOAD-15] @smoke wraps long store names in the mobile hero when CMS is empty', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: FIXTURE.storeName })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
