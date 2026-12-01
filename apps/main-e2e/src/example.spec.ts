import { test, expect } from '@playwright/test';

test('home shows title', async ({ page }) => {
  await page.goto('/');

  expect(await page.locator('h1').innerText()).toContain('oDanilo.dev');
});

test('give me cute animals page renders', async ({ page }) => {
  await page.goto('/give-me-cute-animals');

  expect(await page.locator('h1').innerText()).toContain('give me cute animals');
});
