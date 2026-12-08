import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

// A private test server serves a second service-worker revision on demand.
test('an approved update flushes an edited note before reloading', async ({ page }) => {
  const base = process.env.BASE_PATH || '/Second-brain/';
  const root = resolve('dist');
  let revision = 0;
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const server = createServer((request, response) => {
    void (async () => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname;
      if (path === `${base}__advance`) { revision++; response.end('ok'); return; }
      if (!path.startsWith(base)) { response.writeHead(404).end(); return; }
      const relative = path.slice(base.length) || 'index.html';
      const file = resolve(root, relative);
      if (!file.startsWith(root + sep)) { response.writeHead(404).end(); return; }
      try {
        const data = await readFile(file);
        response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
        response.setHeader('Cache-Control', 'no-store');
        if (relative === 'sw.js') response.end(Buffer.concat([data, Buffer.from(`\n// revision ${revision}\n`)]));
        else response.end(data);
      } catch { response.writeHead(404).end(); }
    })();
  });
  await new Promise<void>(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start');
  const url = `http://127.0.0.1:${address.port}${base}`;
  try {
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.getByRole('button', { name: 'Notiz erstellen', exact: true }).click();
    const title = page.getByRole('textbox', { name: 'Notiztitel' });
    await title.fill('Before update');
    await title.blur();
    await expect(page.getByRole('status').filter({ hasText: 'Lokal gespeichert' })).toBeVisible();
    const other = await page.context().newPage();
    await other.goto(url);
    await other.getByRole('region', { name: 'Alle Notizen' }).getByRole('button', { name: /Before update/ }).click();
    await page.request.get(`${url}__advance`);
    await page.evaluate(async () => { const registration = await navigator.serviceWorker.getRegistration(); if (!registration) throw new Error('No registration'); await registration.update(); });
    await expect(page.getByText('Ein Update ist verfügbar.')).toBeVisible();
    await expect(other.getByText('Ein Update ist verfügbar.')).toBeVisible();
    await title.fill('Edited just before update');
    const reloaded = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Speichern und neu laden' }).click();
    await reloaded;
    await expect(page.getByRole('region', { name: 'Alle Notizen' }).getByRole('button', { name: /Edited just before update/ })).toBeVisible();
    await expect(other.getByRole('textbox', { name: 'Notiztitel' })).toBeVisible();
    await expect(other.getByText('Ein Update ist verfügbar.')).toBeVisible();
    const otherReload = other.waitForEvent('load');
    await other.getByRole('button', { name: 'Speichern und neu laden' }).click();
    await otherReload;
    await expect(other.getByRole('region', { name: 'Alle Notizen' }).getByRole('button', { name: /Edited just before update/ })).toBeVisible();
    await other.close();
  } finally { await new Promise<void>(resolveClose => server.close(() => resolveClose())); }
});
