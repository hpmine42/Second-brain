import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrainDatabase } from '../src/database/schema';
import { PreferencesRepository } from '../src/database/preferences';
let db: BrainDatabase;
beforeEach(() => { db = new BrainDatabase(`preferences-${crypto.randomUUID()}`); });
afterEach(async () => { await db.delete(); });
describe('settings and migration', () => {
  it('validates saved settings and falls back from corrupt values', async () => {
    const preferences = new PreferencesRepository(db);
    expect(await preferences.get()).toEqual({ spellcheck: true });
    await preferences.set({ spellcheck: false });
    expect(await preferences.get()).toEqual({ spellcheck: false });
    await db.settings.put({ key: 'preferences', value: { spellcheck: 'yes' }, updatedAt: Date.now() });
    expect(await preferences.get()).toEqual({ spellcheck: true });
  });
  it('initializes one stable device id across competing connections', async () => {
    const other = new BrainDatabase(db.name);
    try {
      const [a, b] = await Promise.all([new PreferencesRepository(db).initialize(), new PreferencesRepository(other).initialize()]);
      expect(a).toBe(b);
      expect((await db.meta.get('schemaVersion'))?.value).toBe(3);
    } finally { other.close(); }
  });
  it('migrates v1 without removing existing notes or bodies', async () => {
    const legacy = new Dexie(db.name);
    legacy.version(1).stores({ notes: 'id, updatedAt, createdAt, deletedAt, kind, &activeDailyDate', noteBodies: 'noteId', versions: 'id, noteId, createdAt' });
    await legacy.open();
    await legacy.table('notes').add({ id: 'old', title: 'Kept' });
    await legacy.table('noteBodies').add({ noteId: 'old', content: { type: 'doc' }, plainText: 'Kept', contentVersion: 1 });
    legacy.close();
    await db.open();
    expect((await db.notes.get('old'))?.title).toBe('Kept');
    expect((await db.noteBodies.get('old'))?.plainText).toBe('Kept');
    expect((await db.meta.get('schemaVersion'))?.value).toBe(3);
  });
  it('migrates v2 and preserves existing records and settings', async () => {
    const legacy = new Dexie(db.name);
    legacy.version(1).stores({ notes: 'id, updatedAt, createdAt, deletedAt, kind, &activeDailyDate', noteBodies: 'noteId', versions: 'id, noteId, createdAt' });
    legacy.version(2).stores({ settings: 'key', meta: 'key' });
    await legacy.open();
    await legacy.table('notes').add({ id: 'old-v2', title: 'Kept v2' });
    await legacy.table('settings').add({ key: 'preferences', value: { spellcheck: false }, updatedAt: 0 });
    legacy.close();
    await db.open();
    expect((await db.notes.get('old-v2'))?.title).toBe('Kept v2');
    expect(await new PreferencesRepository(db).get()).toEqual({ spellcheck: false });
    expect((await db.meta.get('schemaVersion'))?.value).toBe(3);
    expect(await db.attachments.count()).toBe(0);
  });

});
