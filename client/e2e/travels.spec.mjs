import { test, expect, signUp, sectionTitled } from './fixtures.mjs';

test('a new user plans a trip and sees its route on the globe', async ({ page }) => {
  await signUp(page);
  await page.goto('/trips');
  await page.getByRole('button', { name: 'New Trip' }).click();
  await page.getByLabel('Title *').fill('Levant loop');
  await page.getByLabel('Start Date *').fill('2027-04-01');
  await page.getByLabel('End Date *').fill('2027-04-14');
  await page.getByRole('button', { name: 'Create Trip' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Levant loop' })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Add a country to the trip' });
  for (const name of ['Egypt', 'Jordan']) {
    await search.fill(name);
    await page.locator('li', { hasText: name }).getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }

  const route = sectionTitled(page, 'Route');
  await route.scrollIntoViewIfNeeded();
  await expect(route.getByRole('group', { name: /Egypt and Jordan/ })).toBeVisible();
  await expect(route.locator('[data-stop="2"]')).toBeAttached();
  await expect(route.locator('path[data-route]')).toBeAttached();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL('/trips');
});

test('a visit and a wishlist country show on the My World globe and map', async ({ page }) => {
  await signUp(page);
  await page.goto('/countries/kenya');
  await page.getByRole('button', { name: 'Mark as Visited' }).click();
  const form = page.getByRole('dialog', { name: 'Add Visit' });
  await form.getByLabel('Visit Date *').fill('2026-08-10');
  await form.getByRole('button', { name: 'Add Visit' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('button', { name: 'Mark as Visited' })).toBeHidden();

  await page.goto('/countries/tanzania');
  await page.getByRole('button', { name: 'Add to Wishlist' }).click();
  await expect(page.getByRole('button', { name: 'In Wishlist' })).toBeVisible();

  await page.goto('/my-world');
  const globe = page.getByRole('group', { name: /Globe of your travels/ });
  const kenya = globe.getByRole('link', { name: 'Kenya' });
  await expect(kenya).toBeAttached();
  await expect(globe.locator('a[data-kind="wishlist"]')).toHaveCount(1);
  await expect(page.getByText('On your wishlist').first()).toBeVisible();

  await page.getByRole('button', { name: 'Flat map' }).click();
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(2);
  await expect(page.locator('.wishlist-marker')).toHaveCount(1);
  await page.reload();
  // The choice of view is remembered.
  await expect(page.getByRole('button', { name: 'Flat map' })).toHaveAttribute('aria-pressed', 'true');
});
