// Shared pieces for the browser tests.
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  // Every test fails if its page throws or logs an error to the console.
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
    });
    await use(page);
    expect(errors, 'errors in the page').toEqual([]);
  },
});

export { expect };

let users = 0;

/** Signs up a new user through the form and waits until they are signed in. */
export async function signUp(page) {
  users += 1;
  const name = `e2e${Date.now().toString(36)}${process.pid}${users}`;
  await page.goto('/register');
  await page.getByLabel('First Name').fill('Test');
  await page.getByLabel('Last Name').fill('Traveller');
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Email').fill(`${name}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('secret123');
  await page.getByLabel('Confirm Password').fill('secret123');
  await page.getByRole('button', { name: 'Sign Up' }).click();
  await expect(page).toHaveURL('/');
  return name;
}

/** The section of the page under the heading `name`. */
export const sectionTitled = (page, name) =>
  page.locator('section, .card').filter({ has: page.getByRole('heading', { name, exact: true }) }).last();
