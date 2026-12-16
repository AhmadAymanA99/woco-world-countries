import { test, expect, sectionTitled } from './fixtures.mjs';

test('a country page shows its facts, attractions and globe @phone', async ({ page }) => {
  await page.goto('/countries/japan');
  await expect(page.getByRole('heading', { level: 1, name: 'Japan' })).toBeVisible();

  const location = sectionTitled(page, 'Geographic Location');
  await location.scrollIntoViewIfNeeded();
  await expect(location).toContainText(/\d+(\.\d+)?°N, \d+(\.\d+)?°E/);
  await expect(location.locator('path[data-country="JP"]')).toBeAttached();

  // Attractions open on a map; the list has their photos.
  const attractions = sectionTitled(page, /Tourist Attractions/);
  await attractions.scrollIntoViewIfNeeded();
  await expect(attractions.locator('.leaflet-marker-icon').first()).toBeVisible();
  await attractions.getByRole('button', { name: 'List' }).click();
  await expect(attractions.locator('img[src*="wikimedia.org"]').first()).toBeVisible();
});

test('a southern, western country says S and W', async ({ page }) => {
  await page.goto('/countries/brazil');
  await expect(sectionTitled(page, 'Geographic Location')).toContainText(/°S, \d+(\.\d+)?°W/);
});

test('Arabic pages are laid out right to left @phone', async ({ page }) => {
  await page.goto('/ar/countries/egypt');
  await expect(page.getByRole('heading', { level: 1, name: 'مصر' })).toBeVisible();
  // The app's own layout direction, not just <html dir> (see the RTL fix of 8f1db68).
  const direction = await page.locator('#root').evaluate((root) => getComputedStyle(root.firstElementChild).direction);
  expect(direction).toBe('rtl');
  await expect(page.getByText(/شمالاً/).first()).toBeVisible();
});

test('an unknown page says so', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
