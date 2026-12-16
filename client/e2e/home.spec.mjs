import { test, expect } from './fixtures.mjs';

test('the home page lists countries and its globe leads to a country @phone', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('one country');
  await expect(page.getByText('196 countries')).toBeVisible();

  const globe = page.locator('section[aria-labelledby="home-globe-title"]');
  await globe.scrollIntoViewIfNeeded();
  await expect(globe.getByRole('group', { name: /Globe of the world's countries/ })).toBeVisible();
  await expect(globe.locator('path[data-code]').first()).toBeAttached();

  await globe.getByRole('button', { name: 'Surprise me' }).click();
  const card = globe.locator('[aria-live]');
  await expect(card.getByRole('heading')).not.toBeEmpty();
  const open = card.getByRole('link', { name: /^Open / });
  const address = await open.getAttribute('href');
  expect(address).toMatch(/^\/countries\/[a-z-]+$/);
  await open.click();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty();
});

test('searching from the home page finds a country', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search a country or capital…' }).fill('Tokyo');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/countries\?q=Tokyo/);
  await expect(page.getByRole('link', { name: /Japan/ }).first()).toBeVisible();
});
