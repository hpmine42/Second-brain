import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrainDatabase } from '../src/database/schema';
import { NotesRepository } from '../src/database/notes';
import { BackupRepository, parseBackup } from '../src/database/backup';

let source: BrainDatabase, destination: BrainDatabase;
beforeEach(() => { source = new BrainDatabase(`source-${crypto.randomUUID()}`); destination = new BrainDatabase(`destination-${crypto.randomUUID()}`); });
afterEach(async () => { await source.delete(); await destination.delete(); });
const doc = (value: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] });

describe('backup', () => {
  it('round-trips documents, versions, trashed notes and settings into an empty database', async () => {
    const notes = new NotesRepository(source);
    const first = await notes.create('First');
    await notes.save(first.id, first.rev, 'First', doc('hello'), 'hello');
    const trashed = await notes.create('Trashed');
    await notes.trash(trashed.id, trashed.rev);
    await source.settings.put({ key: 'preferences', value: { spellcheck: false }, updatedAt: Date.now() });
    const exported = await new BackupRepository(source).export('dark');
    const parsed = parseBackup(JSON.stringify(exported));
    expect(await new BackupRepository(destination).importCopies(parsed)).toEqual({ imported: 2, copied: 0, convertedDailies: 0 });
    const reopened = await new NotesRepository(destination).get(first.id);
    expect(reopened?.body.plainText).toBe('hello');
    expect((await new NotesRepository(destination).get(trashed.id))?.note.deletedAt).not.toBeNull();
    expect(await destination.versions.count()).toBe(await source.versions.count());
    expect((await destination.settings.get('preferences'))?.value).toEqual({ spellcheck: false });
  });
  it('round-trips links and metadata in v6 and accepts strict v1–v5 backups', async () => {
    const repository = new NotesRepository(source);
    const note = await repository.create('Starred');
    await repository.toggleFavorite(note.id);
    await repository.togglePinned(note.id);
    await repository.addTag(note.id, 'Research');
    await repository.setInbox(note.id, true);
    const dangling = crypto.randomUUID();
    await source.notes.update(note.id, { links: [dangling] });
    const exported = await new BackupRepository(source).export('system');
    expect(exported.formatVersion).toBe(7);
    const current = { format: exported.format, schemaVersion: 2, formatVersion: 6, appVersion: exported.appVersion, exportedAt: exported.exportedAt, counts: { notes: exported.counts.notes, bodies: exported.counts.bodies, versions: exported.counts.versions }, notes: exported.notes, bodies: exported.bodies, versions: exported.versions, settings: exported.settings, theme: exported.theme, meta: exported.meta };
    expect(parseBackup(JSON.stringify(current)).formatVersion).toBe(6);
    await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(current)));
    expect((await new NotesRepository(destination).get(note.id))?.note.favorite).toBe(true);
    expect((await new NotesRepository(destination).get(note.id))?.note.pinned).toBe(true);
    expect((await new NotesRepository(destination).get(note.id))?.note.tags).toEqual(['Research']);
    expect((await new NotesRepository(destination).get(note.id))?.note.inbox).toBe(true);
    expect((await new NotesRepository(destination).get(note.id))?.note.links).toEqual([dangling]);
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 5 }))).toThrow();
    const v5Notes = current.notes.map(item => { const old = { ...item }; if ('links' in old) delete old.links; return old; });
    const v5 = { ...current, formatVersion: 5, notes: v5Notes };
    expect(parseBackup(JSON.stringify(v5)).formatVersion).toBe(5);
    expect((await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(v5)))).copied).toBe(1);
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 4 }))).toThrow();
    const v4Notes = v5Notes.map(item => { const old = { ...item }; if ('inbox' in old) delete old.inbox; return old; });
    const v4 = { ...current, formatVersion: 4, notes: v4Notes };
    expect(parseBackup(JSON.stringify(v4)).formatVersion).toBe(4);
    expect((await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(v4)))).copied).toBe(1);
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 3 }))).toThrow();
    const v3Notes = v4Notes.map(item => { const old = { ...item }; if ('tags' in old) delete old.tags; return old; });
    const v3 = { ...current, formatVersion: 3, notes: v3Notes };
    expect(parseBackup(JSON.stringify(v3)).formatVersion).toBe(3);
    expect((await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(v3)))).copied).toBe(1);
    const v2Notes = v3Notes.map(item => { const old = { ...item }; if ('pinned' in old) delete old.pinned; return old; });
    const v2 = { ...current, formatVersion: 2, notes: v2Notes };
    expect(parseBackup(JSON.stringify(v2)).formatVersion).toBe(2);
    const v2Result = await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(v2)));
    expect(v2Result.copied).toBe(1);
    const v2Copy = (await new NotesRepository(destination).list()).find(item => item.id !== note.id && item.pinned === undefined)!
    expect(v2Copy.favorite).toBe(true);
    expect(v2Copy.pinned).toBeUndefined();
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 2 }))).toThrow();
    const legacyNotes = v2Notes.map(item => { const old = { ...item }; if ('favorite' in old) delete old.favorite; return old; });
    const legacy = { ...current, formatVersion: 1, notes: legacyNotes };
    expect(parseBackup(JSON.stringify(legacy)).formatVersion).toBe(1);
    expect((await new BackupRepository(destination).importCopies(parseBackup(JSON.stringify(legacy)))).copied).toBe(1);
    expect(() => parseBackup(JSON.stringify({ ...current, notes: current.notes.map(item => ({ ...item, pinned: 'yes' })) }))).toThrow();
    expect(() => parseBackup(JSON.stringify({ ...current, notes: current.notes.map(item => ({ ...item, inbox: 'yes' })) }))).toThrow();
    for (const links of [['not-a-uuid'], [dangling, dangling], [note.id]]) expect(() => parseBackup(JSON.stringify({ ...current, notes: current.notes.map(item => ({ ...item, links })) }))).toThrow();
    for (const tags of [['same', 'SAME'], [' spaced '], [''], ['bad\nname'], ['x'.repeat(41)], Array(21).fill('x')]) {
      expect(() => parseBackup(JSON.stringify({ ...current, notes: current.notes.map(item => ({ ...item, tags })) }))).toThrow();
    }
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 1 }))).toThrow();
    expect(() => parseBackup(JSON.stringify({ ...current, formatVersion: 999 }))).toThrow();
  });
  it('remaps links to imported copies and keeps missing references from pointing at unrelated local notes', async () => {
    const repository = new NotesRepository(source);
    const first = await repository.create('First');
    const second = await repository.create('Second');
    const missing = crypto.randomUUID();
    await repository.addLink(first.id, second.id);
    await source.notes.update(first.id, { links: [second.id, missing] });
    const backup = await new BackupRepository(source).export('system');
    const imported = new BackupRepository(destination);
    await imported.importCopies(backup);
    // Add a local record with the absent ID: imported dangling references must not attach to it.
    await destination.notes.add({ ...second, id: missing, title: 'Unrelated local note' });
    const result = await imported.importCopies(backup);
    expect(result.copied).toBe(2);
    const copies = await new NotesRepository(destination).list();
    const firstCopy = copies.find(note => note.title === 'First' && note.id !== first.id)!;
    const secondCopy = copies.find(note => note.title === 'Second' && note.id !== second.id)!;
    expect(firstCopy.links).toContain(secondCopy.id);
    expect(firstCopy.links).not.toContain(second.id);
    expect(firstCopy.links).not.toContain(missing);
    expect(firstCopy.links).toHaveLength(2);
    expect(await destination.notes.get(firstCopy.links![1]!)).toBeUndefined();
  });
  it('preserves existing notes by importing colliding IDs as copies', async () => {
    const sourceNotes = new NotesRepository(source);
    const note = await sourceNotes.create('Original');
    const service = new BackupRepository(destination);
    const backup = await new BackupRepository(source).export('system');
    await service.importCopies(backup);
    const local = await new NotesRepository(destination).get(note.id);
    await new NotesRepository(destination).save(note.id, local!.note.rev, 'Local edit', doc('local'), 'local');
    expect(await service.importCopies(backup)).toEqual({ imported: 1, copied: 1, convertedDailies: 0 });
    expect((await new NotesRepository(destination).get(note.id))?.note.title).toBe('Local edit');
    expect((await new NotesRepository(destination).list()).map(n => n.title)).toContain('Original');
  });
  it('keeps both active daily notes by importing a duplicate as a regular note', async () => {
    await new NotesRepository(source).getOrCreateDaily('2026-12-06');
    await new NotesRepository(destination).getOrCreateDaily('2026-12-06');
    const result = await new BackupRepository(destination).importCopies(await new BackupRepository(source).export('system'));
    expect(result.convertedDailies).toBe(1);
    expect(await destination.notes.where('activeDailyDate').equals('2026-12-06').count()).toBe(1);
    expect(await destination.notes.count()).toBe(2);
  });
  it('rejects bad JSON, newer schema, invalid counts and malicious document links', async () => {
    await new NotesRepository(source).create('Safe');
    const backup = await new BackupRepository(source).export('system');
    expect(() => parseBackup('{')).toThrow('valid JSON');
    expect(() => parseBackup(JSON.stringify({ ...backup, schemaVersion: 999 }))).toThrow('newer');
    expect(() => parseBackup(JSON.stringify({ ...backup, counts: { ...backup.counts, notes: 99 } }))).toThrow('counts');
    const unsafe = { ...backup, bodies: backup.bodies.map(body => ({ ...body, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'click', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] } })) };
    expect(() => parseBackup(JSON.stringify(unsafe))).toThrow('unsafe link');
    expect(() => parseBackup('{"__proto__":{}}')).toThrow('forbidden');
    expect(await destination.notes.count()).toBe(0);
  });
  it('rolls back the entire import when a body write fails', async () => {
    await new NotesRepository(source).create('One');
    const backup = await new BackupRepository(source).export('system');
    const hook = () => { throw new Error('simulated write failure'); };
    destination.noteBodies.hook('creating', hook);
    await expect(new BackupRepository(destination).importCopies(backup)).rejects.toThrow('simulated write failure');
    destination.noteBodies.hook('creating').unsubscribe(hook);
    expect(await destination.notes.count()).toBe(0);
    expect(await destination.noteBodies.count()).toBe(0);
  });
});
