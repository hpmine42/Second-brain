import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('creates, edits, reloads, trashes and restores a note', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  const title = page.getByRole('textbox', { name: 'Note title' });
  await title.fill('A useful thought');
  const body = page.getByRole('textbox', { name: 'Note body' });
  await body.fill('A sentence to remember.');
  await body.press('Tab');
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await page.reload();
  await page.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /A useful thought/ }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('A useful thought');
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('A sentence to remember.');
  await page.getByRole('button', { name: 'Move note to trash' }).click();
  await page.getByRole('button', { name: 'Trash', exact: true }).click();
  await expect(page.getByText('A useful thought')).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('button', { name: 'All notes', exact: true }).or(page.getByRole('button', { name: 'Notes', exact: true })).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: /A useful thought/ })).toBeVisible();
});

test('appearance persists and the layout fits the viewport', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('normal use makes no external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  const origin = new URL(baseURL!).origin;
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Local only');
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  expect(external).toEqual([]);
});

test('permanent deletion requires confirmation', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Disposable note');
  await page.getByRole('button', { name: 'Move note to trash' }).click();
  await page.getByRole('button', { name: 'Trash', exact: true }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('This cannot be undone.', { exact: false })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Disposable note')).toBeVisible();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByText('Disposable note')).toHaveCount(0);
});

test('a clean editor follows changes from another tab', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  const firstTitle = page.getByRole('textbox', { name: 'Note title' });
  await firstTitle.fill('Shared thought');
  await firstTitle.blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Shared thought/ }).click();
  await expect(other.getByRole('textbox', { name: 'Note title' })).toHaveValue('Shared thought');
  await firstTitle.fill('Updated in first tab');
  await firstTitle.blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await expect(other.getByRole('textbox', { name: 'Note title' })).toHaveValue('Updated in first tab');
  await other.close();
});

test('a stale draft can be saved as a copy without overwriting the other tab', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  const firstTitle = page.getByRole('textbox', { name: 'Note title' });
  await firstTitle.fill('Original');
  await firstTitle.blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Original/ }).click();
  const secondTitle = other.getByRole('textbox', { name: 'Note title' });
  await expect(secondTitle).toHaveValue('Original');
  // Change the background draft without blurring it, then commit the other tab first.
  await secondTitle.evaluate(element => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(element, 'Second draft');
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await firstTitle.fill('First version');
  await firstTitle.blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await expect(other.getByRole('alert').filter({ hasText: 'changed in another window' })).toBeVisible();
  await other.getByRole('button', { name: 'Save draft as a new note' }).click();
  await expect(other.getByRole('textbox', { name: 'Note title' })).toHaveValue('Second draft');
  await other.getByRole('button', { name: 'All notes', exact: true }).or(other.getByRole('button', { name: 'Notes', exact: true })).filter({ visible: true }).click();
  await expect(other.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /First version/ })).toBeVisible();
  await other.close();
});

test('checklists and tables can be edited and survive reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Structured note');
  await page.getByRole('textbox', { name: 'Note body' }).focus();
  await page.getByRole('button', { name: 'Checklist', exact: true }).click();
  await page.keyboard.type('A task');
  await page.getByRole('checkbox').check();
  await page.getByRole('textbox', { name: 'Note body' }).focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Insert table' }).click();
  await expect(page.locator('.note-prose table')).toBeVisible();
  await page.getByRole('button', { name: 'Add row', exact: true }).click();
  await expect(page.locator('.note-prose table tr')).toHaveCount(4);
  await page.getByRole('textbox', { name: 'Note title' }).focus();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await page.reload();
  await page.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Structured note/ }).click();
  await expect(page.locator('.note-prose table tr')).toHaveCount(4);
  await expect(page.locator('.note-prose input[type=checkbox]')).toBeChecked();
});

test('exports a backup, previews it and imports copies without overwriting', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Backup example');
  await page.getByRole('textbox', { name: 'Note body' }).fill('A saved thought.');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  await page.locator('#backup-file').setInputFiles(path!);
  await expect(page.getByText('Backup preview')).toBeVisible();
  await page.getByRole('button', { name: 'Import notes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Imported 1 notes' })).toBeVisible();
  await page.getByRole('button', { name: 'All notes', exact: true }).or(page.getByRole('button', { name: 'Notes', exact: true })).filter({ visible: true }).click();
  await expect(page.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Backup example/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#backup-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
  await expect(page.getByRole('alert').filter({ hasText: 'not a valid JSON backup' })).toBeVisible();
});

test('search finds body text and updates after edits and trash', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Garden ideas');
  await page.getByRole('textbox', { name: 'Note body' }).fill('Grow tomatoes in summer.');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search notes' });
  await search.fill('tomat');
  await expect(page.getByRole('button', { name: /Garden ideas/ })).toBeVisible();
  await page.getByRole('button', { name: /Garden ideas/ }).click();
  await page.getByRole('textbox', { name: 'Note body' }).fill('Orchids in winter.');
  await page.keyboard.press('Control+k');
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('orchid');
  await expect(page.getByRole('button', { name: /Garden ideas/ })).toBeVisible();
  await page.getByRole('button', { name: /Garden ideas/ }).click();
  await page.getByRole('button', { name: 'Move note to trash' }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('orchid');
  await expect(page.getByText('No notes found.')).toBeVisible();
});

test('manifest resolves under the base and cached app works offline', async ({ page, context, baseURL }) => {
  await page.goto('./');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();
  const manifestURL = new URL(manifestHref!, baseURL);
  const response = await page.request.get(manifestURL.href);
  const manifest = await response.json() as { start_url: string; scope: string; icons: { src: string }[] };
  expect(new URL(manifest.start_url, manifestURL).href).toBe(baseURL);
  expect(new URL(manifest.scope, manifestURL).href).toBe(baseURL);
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Offline thought');
  await page.getByRole('textbox', { name: 'Note body' }).fill('A thought saved without a connection.');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('connection');
  await expect(page.getByRole('button', { name: /Offline thought/ })).toBeVisible();
  await context.setOffline(false);
});

test('today opens a single local daily note and saves the previous note', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Pending before daily');
  if (await page.getByRole('button', { name: 'Back to notes' }).isVisible()) await page.getByRole('button', { name: 'Back to notes' }).click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  const todayTitle = page.getByRole('textbox', { name: 'Note title' });
  await expect(todayTitle).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  const date = await todayTitle.inputValue();
  await page.getByRole('textbox', { name: 'Note body' }).fill('A daily thought');
  await page.getByRole('textbox', { name: 'Note title' }).focus();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(other.getByRole('textbox', { name: 'Note title' })).toHaveValue(date);
  await expect(other.getByRole('textbox', { name: 'Note body' })).toContainText('A daily thought');
  expect(await other.getByRole('region', { name: 'All notes', includeHidden: true }).getByRole('button', { name: date, exact: false, includeHidden: true }).count()).toBe(1);
  await other.close();
  await page.reload();
  await expect(page.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Pending before daily/ })).toBeVisible();
});

test('history restores a snapshot only after confirmation and preserves the previous note', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Before history restore');
  await page.getByRole('textbox', { name: 'Note body' }).fill('Keep this content');
  await page.getByRole('textbox', { name: 'Note title' }).focus();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await page.getByRole('button', { name: 'Note history' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Untitled note/ }).click();
  await dialog.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title', includeHidden: true })).toHaveValue('Before history restore');
  await dialog.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('');
  await page.getByRole('button', { name: 'Note history' }).click();
  await dialog.getByRole('button', { name: /Before history restore/ }).click();
  await expect(dialog.getByText('Keep this content')).toBeVisible();
  await dialog.getByRole('button', { name: 'Restore this version' }).click();
  await dialog.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('Before history restore');
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('Keep this content');
});

test('a trashed daily date collision can be recovered as a regular note', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Original daily');
  await page.getByRole('textbox', { name: 'Note body' }).fill('Old daily contents');
  await page.getByRole('button', { name: 'Move note to trash' }).click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Replacement daily');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await page.getByRole('button', { name: 'Trash', exact: true }).click();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'active daily note already exists' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore as regular note' }).click();
  await page.getByRole('button', { name: 'All notes', exact: true }).or(page.getByRole('button', { name: 'Notes', exact: true })).filter({ visible: true }).click();
  const list = page.getByRole('region', { name: 'All notes' });
  await expect(list.getByRole('button', { name: /Replacement daily/ })).toBeVisible();
  await list.getByRole('button', { name: /Original daily/ }).click();
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('Old daily contents');
});

test('history refuses to replace a newer edit from another tab', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Shared before history');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /Shared before history/ }).click();
  await page.getByRole('button', { name: 'Note history' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Untitled note/ }).click();
  const otherTitle = other.getByRole('textbox', { name: 'Note title' });
  await otherTitle.fill('Other tab wins');
  await otherTitle.blur();
  await expect(other.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await expect(page.locator('input[aria-label="Note title"]')).toHaveValue('Other tab wins');
  await dialog.getByRole('button', { name: 'Restore this version' }).click();
  await dialog.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(dialog.getByRole('alert')).toContainText('changed in another window');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('Other tab wins');
  await other.close();
});

test('favorites persist, filter locally, and follow another tab', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('A favorite');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await page.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(page.getByRole('button', { name: 'Remove from favorites' })).toHaveAttribute('aria-pressed', 'true');
  if (await page.getByRole('button', { name: 'Back to notes' }).isVisible()) await page.getByRole('button', { name: 'Back to notes' }).click();
  await page.getByRole('button', { name: 'Create note' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('');
  await page.getByRole('textbox', { name: 'Note title' }).fill('Not a favorite');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  if (await page.getByRole('button', { name: 'Back to notes' }).isVisible()) await page.getByRole('button', { name: 'Back to notes' }).click();
  await page.getByRole('button', { name: 'Show favorites' }).click();
  const list = page.getByRole('region', { name: 'All notes' });
  await expect(list.getByRole('button', { name: /A favorite/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /Not a favorite/ })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Show favorites' }).click();
  await list.getByRole('button', { name: /A favorite/ }).click();
  await expect(page.getByRole('button', { name: 'Remove from favorites' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('region', { name: 'All notes' }).getByRole('button', { name: /A favorite/ }).click();
  await other.getByRole('button', { name: 'Remove from favorites' }).click();
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeVisible();
  await other.close();
});

test('quick capture protects a draft from accidental discard and saves a note', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Previous note');
  if (await page.getByRole('button', { name: 'Back to notes' }).isVisible()) await page.getByRole('button', { name: 'Back to notes' }).click();
  await page.getByRole('button', { name: 'Quick capture' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title (optional)').fill('Captured idea');
  await dialog.getByLabel('Text', { exact: true }).fill('First line\nSecond line');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Discard this unsaved capture');
  await dialog.getByRole('button', { name: 'Keep writing' }).click();
  await expect(dialog.getByLabel('Text', { exact: true })).toHaveValue('First line\nSecond line');
  await dialog.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('Captured idea');
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('Second line');
  await page.reload();
  const list = page.getByRole('region', { name: 'All notes' });
  await expect(list.getByRole('button', { name: /Previous note/ })).toBeVisible();
  await list.getByRole('button', { name: /Captured idea/ }).click();
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('First line');
  await expect(page.getByRole('textbox', { name: 'Note body' })).toContainText('Second line');
});


test('exports the current note as Markdown while offline', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('A "quoted" title');
  await page.getByRole('textbox', { name: 'Note body' }).fill('An offline thought to export.');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Markdown' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^note-[0-9a-f-]+\.md$/);
  const content = await readFile(await download.path(), 'utf8');
  expect(JSON.parse(content.split('\n')[1]!.slice('title: '.length))).toBe('A "quoted" title');
  expect(content).toContain('An offline thought to export.');
  await expect(page.getByText('Markdown download started. Verify the file was saved.')).toBeVisible();
  await context.setOffline(false);
});

test('opens a chosen daily date across tabs without duplicating notes', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Before choosing a date');
  if (await page.getByRole('button', { name: 'Back to notes' }).isVisible()) await page.getByRole('button', { name: 'Back to notes' }).click();
  await page.getByRole('button', { name: 'Choose date' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Date', { exact: true }).fill('2024-02-29');
  await dialog.getByRole('button', { name: 'Open daily note' }).click();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('2024-02-29');
  await page.getByRole('textbox', { name: 'Note body' }).fill('A leap-day note');
  await page.getByRole('textbox', { name: 'Note title' }).focus();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.getByRole('button', { name: 'Choose date' }).click();
  dialog = other.getByRole('dialog');
  await dialog.getByLabel('Date', { exact: true }).fill('2024-02-29');
  await dialog.getByRole('button', { name: 'Open daily note' }).click();
  await expect(other.getByRole('textbox', { name: 'Note body' })).toContainText('A leap-day note');
  await other.close();
  await page.reload();
  const list = page.getByRole('region', { name: 'All notes' });
  await expect(list.getByRole('button', { name: /Before choosing a date/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /2024-02-29/ })).toHaveCount(1);
});

test('the editor is locked until a delayed note switch completes', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Original title');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  const other = await context.newPage();
  await other.goto('./');
  await other.evaluate(async () => {
    const request = indexedDB.open('second-brain-app-v1');
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const transaction = db.transaction('notes', 'readwrite');
    const store = transaction.objectStore('notes');
    let holding = true;
    (window as Window & { releaseTestLock?: () => void }).releaseTestLock = () => { holding = false; };
    function hold() { if (holding) { const requestNext = store.get('missing-test-id'); requestNext.onsuccess = hold; } }
    await new Promise<void>((resolve, reject) => { const first = store.get('missing-test-id'); first.onsuccess = () => { hold(); resolve(); }; first.onerror = () => reject(first.error); });
    transaction.oncomplete = () => db.close();
  });
  await page.getByRole('button', { name: 'New note', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Saving and opening…')).toBeVisible();
  await expect(page.locator('.workspace')).toHaveAttribute('inert', '');
  await page.keyboard.type('must not change the old note');
  await expect(page.locator('input[aria-label="Note title"]')).toHaveValue('Original title');
  await other.evaluate(() => (window as Window & { releaseTestLock?: () => void }).releaseTestLock?.());
  await expect(page.getByRole('textbox', { name: 'Note title' })).toHaveValue('');
  await page.getByRole('textbox', { name: 'Note title' }).fill('New title');
  await page.getByRole('textbox', { name: 'Note title' }).blur();
  await expect(page.getByRole('status', { name: 'Note save status' })).toHaveText('Saved locally');
  await other.close();
  await page.reload();
  const list = page.getByRole('region', { name: 'All notes' });
  await expect(list.getByRole('button', { name: /Original title/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /New title/ })).toBeVisible();
});
