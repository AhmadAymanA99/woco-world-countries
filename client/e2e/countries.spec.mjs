import { test, expect } from './fixtures.mjs';

// The list renders a chunk at a time (src/utils/useProgressiveList.js).
test('the countries list fills in, and Back returns to the same place @phone', async ({ page }) => {
  await page.goto('/countries');
  const cards = page.locator('a.country-card');
  await expect(cards).toHaveCount(196);

  const norway = page.locator('a[href="/countries/norway"]');
  await norway.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(2000);
  await norway.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Norway');

  await page.goBack();
  await expect(cards).toHaveCount(196);
  await expect(norway).toBeInViewport();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(300);

  // A new filter starts the list over and fills it in again.
  await page.getByRole('combobox', { name: 'Filter by continent' }).selectOption('Europe');
  await expect(page).toHaveURL(/continent=Europe/);
  await expect(norway).toBeVisible();
  await expect(page.locator('a.country-card[href="/countries/japan"]')).toHaveCount(0);
});
