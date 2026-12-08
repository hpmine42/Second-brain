import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function expectNoOverflow(page: Page) {
  const detail = await page.evaluate(() => ({
    innerWidth, scrollX, clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
    step: document.querySelector('.tutorial h2')?.textContent,
    offenders: [...document.querySelectorAll<HTMLElement>('body *')].filter(el => el.getBoundingClientRect().right + scrollX > innerWidth + 0.5).slice(0, 16).map(el => ({ tag: el.tagName, className: el.className?.toString(), left: Math.round(el.getBoundingClientRect().left + scrollX), right: Math.round(el.getBoundingClientRect().right + scrollX), width: Math.round(el.getBoundingClientRect().width), scrollWidth: el.scrollWidth })),
  }));
  expect(detail.scrollWidth, JSON.stringify(detail)).toBeLessThanOrEqual(detail.innerWidth);
}

test('German guide can be replayed and follows the app without creating notes', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByRole('button', { name: /Einstellungen/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Anleitung starten' }).click();
  const guide = page.getByRole('region', { name: 'Anleitung' });
  await expect(guide.getByRole('heading', { name: 'Deine Notizen' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Alle Notizen' }).getByRole('heading', { name: /Alle Notizen/ })).toContainText('0');
  for (const title of ['Notiz erstellen', 'Idee festhalten', 'Ordnen und verknüpfen', 'Tagesnotizen', 'Suchen', 'Verbindungen', 'Papierkorb', 'Sicherung']) {
    await guide.getByRole('button', { name: 'Weiter' }).click();
    await expect(guide.getByRole('heading', { name: title })).toBeVisible();
    await expectNoOverflow(page);
  }
  await expect(page.getByRole('heading', { name: /Einstellungen/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  await guide.getByRole('button', { name: 'Zurück' }).click();
  await expect(guide.getByRole('heading', { name: 'Papierkorb' })).toBeVisible();
  await guide.getByRole('button', { name: 'Weiter' }).click();
  await guide.getByRole('button', { name: 'Fertig' }).click();
  await expect(guide).toHaveCount(0);
  await page.getByRole('button', { name: 'Anleitung starten' }).click();
  await expect(guide.getByRole('heading', { name: 'Deine Notizen' })).toBeVisible();
  await guide.getByRole('button', { name: 'Beenden' }).click();
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Alle Notizen' }).getByRole('heading', { name: /Alle Notizen/ })).toContainText('0');
});

test('guide and navigation fit phone and tablet widths', async ({ page }) => {
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.getByRole('button', { name: /Einstellungen/ }).filter({ visible: true }).click();
    await page.getByRole('button', { name: 'Anleitung starten' }).click();
    const guide = page.getByRole('region', { name: 'Anleitung' });
    await expect(guide.getByRole('heading', { name: 'Deine Notizen' })).toBeVisible();
    for (let i = 0; i < 8; i++) {
      await expectNoOverflow(page);
      const buttons = await guide.getByRole('button').all();
      for (const button of buttons) {
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
      await guide.getByRole('button', { name: 'Weiter' }).click();
    }
    await expect(guide.getByRole('heading', { name: 'Sicherung' })).toBeVisible();
    await guide.getByRole('button', { name: 'Fertig' }).click();
  }
});

test('guide can return to its step and search still works after it ends', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Notiz erstellen', exact: true }).click();
  await page.getByRole('textbox', { name: 'Notiztitel' }).fill('Ein Gedanke');
  await page.getByRole('textbox', { name: 'Notiztext' }).fill('Sternenlicht');
  await page.getByRole('button', { name: /Einstellungen/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Anleitung starten' }).click();
  const guide = page.getByRole('region', { name: 'Anleitung' });
  await page.getByRole('button', { name: /Verbindungen/ }).filter({ visible: true }).click();
  await guide.getByRole('button', { name: 'Schritt anzeigen' }).click();
  await expect(page.getByRole('region', { name: 'Alle Notizen' })).toBeVisible();
  for (let i = 0; i < 5; i++) await guide.getByRole('button', { name: 'Weiter' }).click();
  await expect(guide.getByRole('heading', { name: 'Suchen' })).toBeVisible();
  await guide.getByRole('button', { name: 'Beenden' }).click();
  await page.getByRole('searchbox', { name: 'Notizen durchsuchen' }).fill('Sternenlicht');
  await expect(page.getByRole('button', { name: /Ein Gedanke/ })).toBeVisible();
});
