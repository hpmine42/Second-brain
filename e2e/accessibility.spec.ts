import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function check(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }))).toEqual([]);
}

test('primary screens and confirmation dialog have no automated WCAG A/AA violations', async ({ page }) => {
  await page.goto('./');
  await check(page);
  await page.getByRole('button', { name: 'Notiz erstellen', exact: true }).click();
  await page.getByRole('textbox', { name: 'Notiztitel' }).fill('Accessibility example');
  await expect(page.getByRole('status', { name: 'Speicherstatus' })).toHaveText('Lokal gespeichert');
  await check(page);
  await page.getByRole('button', { name: 'Notiz in den Papierkorb' }).click();
  await page.getByRole('button', { name: 'Papierkorb', exact: true }).filter({ visible: true }).click();
  const deleteButton = page.getByRole('button', { name: 'Endgültig löschen' });
  await deleteButton.focus();
  await page.keyboard.press('Enter');
  await check(page);
  await page.keyboard.press('Escape');
  await expect(deleteButton).toBeFocused();
  await page.getByRole('button', { name: 'Wiederherstellen' }).click();
  await page.getByRole('button', { name: /Einstellungen/ }).filter({ visible: true }).click();
  await page.getByLabel('Design').selectOption('light');
  await check(page);
  await page.getByLabel('Design').selectOption('dark');
  await check(page);
  await page.getByRole('button', { name: 'Alle Notizen', exact: true }).or(page.getByRole('button', { name: 'Notizen', exact: true })).filter({ visible: true }).click();
  await page.getByRole('region', { name: 'Alle Notizen' }).getByRole('button', { name: /Accessibility example/ }).click();
  await check(page);
  await page.getByRole('button', { name: 'Suche', exact: true }).filter({ visible: true }).click();
  await page.getByRole('searchbox', { name: 'Notizen durchsuchen' }).fill('Accessibility');
  await expect(page.getByRole('button', { name: /Accessibility example/ })).toBeVisible();
  await check(page);
  await page.getByRole('button', { name: /Verbindungen/ }).filter({ visible: true }).click();
  await expect(page.locator('.graph-list')).toBeVisible();
  await check(page);
});

test('writing comes before note details on desktop and mobile', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('./');
    await page.getByRole('button', { name: 'Notiz erstellen', exact: true }).click();
    const body = page.getByRole('textbox', { name: 'Notiztext' });
    await expect(body).toBeVisible();
    await body.fill('Ein Gedanke');
    const bodyBox = await body.boundingBox();
    const detailsBox = await page.locator('#note-details').boundingBox();
    expect(bodyBox).not.toBeNull();
    expect(detailsBox).not.toBeNull();
    expect(detailsBox!.y).toBeGreaterThan(bodyBox!.y);
    await page.getByRole('link', { name: 'Notizdetails' }).click();
    await expect(page.getByRole('heading', { name: 'Ordnen & ergänzen' })).toBeVisible();
    await page.getByText('Exportieren & sichern', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Diese Notiz sichern' })).toBeVisible();
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
    await check(page);
  }
});

test('redesigned editor supports dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Notiz erstellen', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Notiztext' })).toBeVisible();
  await check(page);
});
