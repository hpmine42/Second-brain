import { expect, test } from '@playwright/test';
test('opens at the repository sub-path', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Second Brain' })).toBeVisible();
});
