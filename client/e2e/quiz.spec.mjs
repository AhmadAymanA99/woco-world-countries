import { test, expect } from './fixtures.mjs';

test('a round of the country quiz, played with the keyboard @phone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Test yourself with the country quiz' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Country quiz' })).toBeVisible();
  await expect(page.locator('path[data-highlight="target"]')).toBeAttached();

  for (let q = 1; q <= 10; q += 1) {
    await expect(page.getByText(`Question ${q} of 10`)).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByText(/^(Right! That's|Not quite. It's) /)).toBeVisible();
    await page.keyboard.press('Enter');
  }

  await expect(page.getByRole('heading', { name: /^You got \d+ of 10$/ })).toBeVisible();
  await expect(page.getByText('A new best score!')).toBeVisible();
  const first = page.getByRole('listitem').getByRole('link').first();
  const address = await first.getAttribute('href');
  await first.click();
  await expect(page).toHaveURL(address);
});

test('the flag quiz shows a flag, then where the country is', async ({ page }) => {
  await page.goto('/ar/quiz');
  await page.getByRole('button', { name: 'علم من هذا؟' }).click();
  await expect(page.getByRole('img', { name: 'العلم المطلوب معرفته' })).toBeVisible();
  // No globe until the question is answered: it would give the answer away.
  await expect(page.getByRole('group', { name: /كرة أرضية/ })).toHaveCount(0);
  await page.getByRole('list').getByRole('button').first().click();
  await expect(page.locator('path[data-highlight="right"]')).toBeAttached();
});
