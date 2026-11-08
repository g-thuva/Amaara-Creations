import { test, expect } from '@playwright/test';

test('missing optional content and builder configuration have usable empty states', async ({ page }) => {
  const errors: string[] = [];
  const quotes: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/custom-builder/quote')) quotes.push(request.url());
  });
  await page.route('**/api/v1/content/pages/*?optional=true', route => route.fulfill({ status: 204 }));
  await page.route('**/api/v1/custom-builder/config?optional=true', route => route.fulfill({ status: 204 }));
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('./about');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const savedDraft = JSON.stringify({ name: 'Keep my sticker plan', width: 4, height: 4, quantity: 2, customText: 'Keep this text', textAlignment: 'center' });
  await page.evaluate(value => sessionStorage.setItem('amaara-custom-builder-draft', value), savedDraft);
  await page.goto('./custom');
  await expect(page.getByRole('heading', { name: 'Custom stickers are currently unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check availability' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore the shop' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add custom design' })).toHaveCount(0);
  expect(quotes).toEqual([]);
  expect(errors).toEqual([]);
  // Let the 600ms draft debounce pass to catch accidental blank autosaves.
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => sessionStorage.getItem('amaara-custom-builder-draft'))).toBe(savedDraft);
  await page.unroute('**/api/v1/custom-builder/config?optional=true');
  await page.getByRole('button', { name: 'Check availability' }).click();
  await expect(page.getByRole('heading', { name: 'Build a custom sticker' })).toBeVisible();
  await expect(page.getByLabel('Design name')).toHaveValue('Keep my sticker plan');
});
