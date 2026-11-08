import { test, expect } from '../fixtures';
import { fillAuthenticator } from '../staffAuth';
  test('exposes the builder and production admin screens to an authorised administrator', async ({ page, fixture }) => {
    await page.goto('./login');
    await page.getByLabel('Email Address', { exact: true }).fill(fixture.adminEmail);
    await page.getByLabel('Password', { exact: true }).fill(fixture.password);
    await fillAuthenticator(page);
    await page.getByRole('button', { name: /^(Sign In|Verify and sign in)$/ }).click();
    await expect(page).not.toHaveURL(/\/login$/);
    await page.goto('./admin/custom-builder');
    await expect(page.getByRole('heading', { name: 'Custom builder configuration' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Test quote' })).toBeEnabled();
    await expect(page.getByText('Version history')).toBeVisible();

    await page.goto('./admin/custom-designs');
    await expect(page.getByRole('heading', { name: 'Custom design production' })).toBeVisible();
    await expect(page.getByLabel('Search order or customer')).toBeEditable();
    await expect(page.getByLabel('Proof state')).toBeEnabled();
    await expect(page.getByLabel('Production state')).toBeEnabled();
  });

  test('an empty deployment opens an editor and saves its first draft before publishing', async ({ page, fixture }) => {
    await page.goto('./login');
    await page.getByLabel('Email Address', { exact: true }).fill(fixture.adminEmail);
    await page.getByLabel('Password', { exact: true }).fill(fixture.password);
    await fillAuthenticator(page);
    await page.getByRole('button', { name: /^(Sign In|Verify and sign in)$/ }).click();
    await expect(page).not.toHaveURL(/\/login$/);

    // A separate empty deployment state; backend setup/publish behavior has its own regression tests.
    let draft: Record<string, unknown> | null = null;
    let published: Record<string, unknown> | null = null;
    await page.route('**/api/v1/admin/custom-builder', route => route.fulfill({
      json: { currency: 'CHF', draft, published, versions: draft ? [draft] : [] },
    }));
    await page.route('**/api/v1/admin/custom-builder/draft', async route => {
      expect(route.request().method()).toBe('POST');
      draft = { ...route.request().postDataJSON(), id: 9001, versionNumber: 1, status: 'Draft' };
      await route.fulfill({ status: 201, json: draft });
    });
    await page.route('**/api/v1/admin/custom-builder/draft/9001/publish', async route => {
      published = { ...draft, status: 'Published' };
      draft = { ...draft, id: 9002, versionNumber: 2 };
      await route.fulfill({ json: { draft, published } });
    });
    await page.goto('./admin/custom-builder');
    await expect(page.getByRole('heading', { name: 'Custom builder configuration' })).toBeVisible();
    await expect(page.getByLabel('Currency', { exact: true })).toHaveValue('CHF');
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Enter all limits and pricing values');
    for (const [label, value] of Object.entries({
      'Minimum width': '2', 'Maximum width': '20', 'Width step': '1',
      'Minimum height': '2', 'Maximum height': '20', 'Height step': '1',
      'Minimum quantity': '1', 'Maximum quantity': '100', 'Quantity step': '1',
      'Price per square unit': '0.5', 'Minimum line price': '0',
    })) await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Draft saved.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.getByText('Draft version 2; published version 1.')).toBeVisible();
  });
