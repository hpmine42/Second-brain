import { expect, test } from '@playwright/test';

test('synthetic 5000-note library can be indexed and searched locally', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  // Wait for Dexie to finish opening the real schema before raw IndexedDB seeding.
  await expect(page.getByRole('region', { name: 'Alle Notizen' }).getByRole('heading', { name: 'Bereit für deine erste Notiz' })).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const open = indexedDB.open('second-brain-app-v1');
    const db = await new Promise<IDBDatabase>((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    const tx = db.transaction(['notes', 'noteBodies'], 'readwrite');
    for (let i = 0; i < 5000; i++) {
      const id = crypto.randomUUID();
      const title = `Synthetic note ${i}`;
      tx.objectStore('notes').add({ id, title, excerpt: 'starlight laboratory', kind: 'note', dailyDate: null, createdAt: i, updatedAt: 5000 - i, deletedAt: null, rev: 1 });
      tx.objectStore('noteBodies').add({ noteId: id, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'starlight laboratory' }] }] }, plainText: 'starlight laboratory', contentVersion: 1 });
    }
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    db.close();
  });
  const reloadStart = Date.now();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Alle Notizen' }).getByRole('heading', { name: /Alle Notizen/ })).toContainText('5000', { timeout: 60_000 });
  const listReady = Date.now();
  await page.getByRole('button', { name: 'Suche', exact: true }).filter({ visible: true }).click();
  await page.getByRole('searchbox', { name: 'Notizen durchsuchen' }).fill('starlight');
  await expect(page.locator('.search-meta')).toHaveText('100 Ergebnisse (erste 100)', { timeout: 90_000 });
  const searchReady = Date.now();
  await expect(page.locator('.search-result')).toHaveCount(100);
  console.log(`Synthetic 5000-note timings: list ${listReady - reloadStart} ms; search/index ${searchReady - listReady} ms (test environment only)`);
});
