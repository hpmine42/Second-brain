import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function check(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }))).toEqual([]);
}

test('primary screens and confirmation dialog have no automated WCAG A/AA violations', async ({ page }) => {
  await page.goto('./');
  await check(page);
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Accessibility example');
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await check(page);
  await page.getByRole('button', { name: 'Move note to trash' }).click();
  await page.getByRole('button', { name: 'Trash', exact: true }).filter({ visible: true }).click();
  const deleteButton = page.getByRole('button', { name: 'Delete permanently' });
  await deleteButton.focus();
  await page.keyboard.press('Enter');
  await check(page);
  await page.keyboard.press('Escape');
  await expect(deleteButton).toBeFocused();
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).click();
  await page.getByLabel('Theme').selectOption('light');
  await check(page);
  await page.getByLabel('Theme').selectOption('dark');
  await check(page);
  await page.getByRole('button', { name: 'All notes', exact: true }).or(page.getByRole('button', { name: 'Notes', exact: true })).filter({ visible: true }).click();
  await page.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Accessibility example/ }).click();
  await check(page);
  await page.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).click();
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('Accessibility');
  await expect(page.getByRole('button', { name: /Accessibility example/ })).toBeVisible();
  await check(page);
  await page.getByRole('button', { name: 'Graph', exact: true }).filter({ visible: true }).click();
  await expect(page.locator('.graph-list')).toBeVisible();
  await check(page);
});
