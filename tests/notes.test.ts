import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrainDatabase } from '../src/database/schema';
import { NotesRepository, RevisionConflict, NoteUnavailable, localDate } from '../src/database/notes';

let db: BrainDatabase;
let notes: NotesRepository;
beforeEach(() => { db = new BrainDatabase(`test-${crypto.randomUUID()}`); notes = new NotesRepository(db); });
afterEach(async () => { await db.delete(); });

describe('notes repository', () => {
  it('creates metadata and body atomically and stores edits with a prior snapshot', async () => {
    const created = await notes.create();
    const saved = await notes.save(created.id, created.rev, 'A title', { type: 'doc', content: [] }, 'Some text');
    expect(saved.rev).toBe(2);
    expect((await notes.get(created.id))?.body.plainText).toBe('Some text');
    expect((await db.versions.where('noteId').equals(created.id).toArray())[0]?.title).toBe('');
    expect((await notes.list()).map(n => n.id)).toEqual([created.id]);
  });
  it('reads ordered metadata and bodies in one snapshot and preserves missing slots', async () => {
    const first = await notes.create('First'); const second = await notes.create('Second');
    await notes.save(second.id, second.rev, 'Edited', { type: 'doc' }, 'body');
    const records = await notes.getMany([second.id, crypto.randomUUID(), first.id]);
    expect(records.map(record => record?.note.title)).toEqual(['Edited', undefined, 'First']);
    expect(records[0]?.body.plainText).toBe('body');
    expect(await notes.getMany([])).toEqual([]);
  });
  it('rejects stale concurrent writes without overwriting the winner', async () => {
    const note = await notes.create();
    const writes = await Promise.allSettled([
      notes.save(note.id, note.rev, 'First', { type: 'doc' }, 'first'),
      notes.save(note.id, note.rev, 'Second', { type: 'doc' }, 'second'),
    ]);
    expect(writes.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = writes.find(result => result.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(RevisionConflict);
    expect((await db.versions.count())).toBe(1);
  });
  it('soft deletes and refuses subsequent stale or deleted saves', async () => {
    const note = await notes.create();
    await notes.trash(note.id, note.rev);
    expect(await notes.list()).toEqual([]);
    expect((await notes.get(note.id))?.note.deletedAt).not.toBeNull();
    await expect(notes.save(note.id, note.rev, '', {}, '')).rejects.toBeInstanceOf(NoteUnavailable);
  });
  it('serializes daily creation and rejects invalid dates', async () => {
    const [first, second] = await Promise.all([notes.getOrCreateDaily('2024-02-29'), notes.getOrCreateDaily('2024-02-29')]);
    expect(first.id).toBe(second.id);
    await expect(notes.getOrCreateDaily('2023-02-29')).rejects.toThrow('valid calendar date');
    expect(localDate(new Date(2024, 2, 31, 23, 30))).toBe('2024-03-31');
  });
  it('prevents restoring a daily when a new daily already exists', async () => {
    const original = await notes.getOrCreateDaily('2026-12-06');
    await notes.trash(original.id, original.rev);
    const replacement = await notes.getOrCreateDaily('2026-12-06');
    await expect(notes.restore(original.id, original.rev + 1)).rejects.toThrow('already exists');
    expect((await notes.get(original.id))?.note.deletedAt).not.toBeNull();
    const recovered = await notes.restore(original.id, original.rev + 1, 'regular');
    expect(recovered.kind).toBe('note');
    expect(recovered.dailyDate).toBeNull();
    expect(recovered.activeDailyDate).toBeUndefined();
    expect((await notes.get(replacement.id))?.note.kind).toBe('daily');
  });
  it('snapshots the current document before restoring a version', async () => {
    const original = await notes.create('Initial');
    const edited = await notes.save(original.id, original.rev, 'Edited', { type: 'doc' }, 'text');
    const version = (await db.versions.where('noteId').equals(original.id).toArray())[0];
    expect(version).toBeDefined();
    const restored = await notes.restoreVersion(original.id, version!.id, edited.rev);
    expect(restored.note.title).toBe('Initial');
    expect((await db.versions.where('noteId').equals(original.id).toArray()).map(v => v.title)).toContain('Edited');
  });
  it('rejects stale restores and leaves the winning note and history untouched', async () => {
    const note = await notes.create('First');
    const saved = await notes.save(note.id, note.rev, 'Second', { type: 'doc' }, 'current');
    const version = (await notes.listVersions(note.id))[0]!;
    const updated = await notes.save(note.id, saved.rev, 'Other tab', { type: 'doc' }, 'winner');
    const before = await notes.listVersions(note.id);
    await expect(notes.restoreVersion(note.id, version.id, saved.rev)).rejects.toBeInstanceOf(RevisionConflict);
    expect((await notes.get(note.id))?.note.rev).toBe(updated.rev);
    expect((await notes.get(note.id))?.note.title).toBe('Other tab');
    expect(await notes.listVersions(note.id)).toEqual(before);
  });
  it('keeps a favorite change when an editor save happens concurrently', async () => {
    const note = await notes.create('Concurrent');
    await Promise.all([
      notes.toggleFavorite(note.id),
      notes.save(note.id, note.rev, 'Edited', { type: 'doc' }, 'Body'),
    ]);
    const updated = await notes.get(note.id);
    expect(updated?.note.title).toBe('Edited');
    expect(updated?.note.favorite).toBe(true);
    expect(updated?.body.plainText).toBe('Body');
    await notes.trash(note.id, updated!.note.rev);
    await expect(notes.toggleFavorite(note.id)).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.restore(note.id, updated!.note.rev + 1);
    expect((await notes.get(note.id))?.note.favorite).toBe(true);
  });
  it('sorts pins before other notes and preserves them across saves, trash and restore', async () => {
    const first = await notes.create('Pinned');
    const second = await notes.create('Recent');
    await db.notes.update(first.id, { updatedAt: 10 });
    await db.notes.update(second.id, { updatedAt: 20 });
    await Promise.all([
      notes.togglePinned(first.id),
      notes.save(first.id, first.rev, 'Pinned edited', { type: 'doc' }, 'text'),
    ]);
    await db.notes.update(first.id, { updatedAt: 10 });
    const saved = await notes.get(first.id);
    expect(saved?.note.pinned).toBe(true);
    expect(saved?.note.rev).toBe(first.rev + 1);
    expect((await notes.list()).map(note => note.id)).toEqual([first.id, second.id]);
    await notes.trash(first.id, saved!.note.rev);
    await expect(notes.togglePinned(first.id)).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.restore(first.id, saved!.note.rev + 1);
    expect((await notes.get(first.id))?.note.pinned).toBe(true);
    await notes.togglePinned(first.id);
    expect((await notes.get(first.id))?.note.pinned).toBe(false);
  });
  it('merges concurrent tag operations and content saves without lost labels', async () => {
    const first = await notes.create('Tagged');
    const otherDb = new BrainDatabase(db.name);
    try {
      const other = new NotesRepository(otherDb);
      await Promise.all([notes.addTag(first.id, '  Project   One '), other.addTag(first.id, 'Ideas'), notes.save(first.id, first.rev, 'Edited', { type: 'doc' }, 'body')]);
      const result = await notes.get(first.id);
      expect(result?.note.tags?.sort()).toEqual(['Ideas', 'Project One']);
      expect(result?.note.title).toBe('Edited');
      expect(result?.note.rev).toBe(first.rev + 1);
      await expect(notes.addTag(first.id, 'project one')).rejects.toThrow('already');
      await expect(notes.addTag(first.id, 'bad\ncontrol')).rejects.toThrow('control');
      await expect(notes.addTag(first.id, 'x'.repeat(41))).rejects.toThrow('1–40');
      await Promise.all([notes.removeTag(first.id, 'ideas'), other.addTag(first.id, 'Next')]);
      expect((await notes.get(first.id))?.note.tags?.sort()).toEqual(['Next', 'Project One']);
      await notes.trash(first.id, result!.note.rev);
      await expect(other.addTag(first.id, 'No')).rejects.toBeInstanceOf(NoteUnavailable);
      await notes.restore(first.id, result!.note.rev + 1);
      expect((await notes.get(first.id))?.note.tags?.sort()).toEqual(['Next', 'Project One']);
    } finally { otherDb.close(); }
  });
  it('limits the number of tags without changing existing labels', async () => {
    const note = await notes.create();
    for (let i = 0; i < 20; i++) await notes.addTag(note.id, `tag ${i}`);
    await expect(notes.addTag(note.id, 'extra')).rejects.toThrow('at most 20');
    expect((await notes.get(note.id))?.note.tags).toHaveLength(20);
  });
  it('keeps inbox state through concurrent saves and trash while capture creation is atomic', async () => {
    const note = await notes.createFromDraft('Capture', { type: 'doc' }, 'draft', { inbox: true });
    expect(note.inbox).toBe(true);
    await Promise.all([notes.setInbox(note.id, false), notes.save(note.id, note.rev, 'Edited', { type: 'doc' }, 'body')]);
    const saved = await notes.get(note.id);
    expect(saved?.note.title).toBe('Edited');
    expect(saved?.note.inbox).toBe(false);
    await notes.setInbox(note.id, true);
    await notes.trash(note.id, saved!.note.rev);
    await expect(notes.setInbox(note.id, false)).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.restore(note.id, saved!.note.rev + 1);
    expect((await notes.get(note.id))?.note.inbox).toBe(true);
  });
  it('links active notes without losing concurrent edits and keeps dangling links removable', async () => {
    const first = await notes.create('First');
    const target = await notes.create('Target');
    await Promise.all([notes.addLink(first.id, target.id), notes.save(first.id, first.rev, 'Edited', { type: 'doc' }, 'body')]);
    expect((await notes.get(first.id))?.note.links).toEqual([target.id]);
    await expect(notes.addLink(first.id, target.id)).rejects.toThrow('already');
    await expect(notes.addLink(first.id, first.id)).rejects.toThrow('itself');
    await notes.trash(target.id, target.rev);
    await expect(notes.addLink(first.id, target.id)).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.removeLink(first.id, target.id);
    expect((await notes.get(first.id))?.note.links).toEqual([]);
  });
  it('updates a collection independently of concurrent note saves', async () => {
    const note = await notes.create('Grouped');
    await Promise.all([notes.setCollection(note.id, '  Research   projects '), notes.save(note.id, note.rev, 'Edited', { type: 'doc' }, 'text')]);
    const saved = await notes.get(note.id);
    expect(saved?.note.collection).toBe('Research projects');
    expect(saved?.note.title).toBe('Edited');
    await notes.trash(note.id, saved!.note.rev);
    await expect(notes.setCollection(note.id, 'Other')).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.restore(note.id, saved!.note.rev + 1);
    expect((await notes.get(note.id))?.note.collection).toBe('Research projects');
    await notes.setCollection(note.id, null);
    expect((await notes.get(note.id))?.note.collection).toBeUndefined();
  });
  it('renames tags atomically across active and trashed notes without overwriting edits', async () => {
    const first = await notes.create('First');
    const second = await notes.create('Second');
    await notes.addTag(first.id, 'Old');
    await notes.addTag(first.id, 'New');
    await notes.addTag(second.id, 'old');
    await notes.trash(second.id, second.rev);
    expect((await notes.tagCounts()).find(tag => tag.key === 'old')?.noteIds.length).toBe(2);
    await expect(notes.renameTag('Old', 'New', [first.id])).rejects.toThrow('tag list changed');
    await expect(notes.renameTag('Old', 'New', [first.id, crypto.randomUUID()])).rejects.toThrow('tag list changed');
    await Promise.all([notes.renameTag('Old', 'New', [first.id, second.id]), notes.save(first.id, first.rev, 'Edited', { type: 'doc' }, 'text')]);
    expect((await notes.get(first.id))?.note.tags).toEqual(['New']);
    expect((await notes.get(first.id))?.note.title).toBe('Edited');
    expect((await notes.get(second.id))?.note.tags).toEqual(['New']);
    expect((await notes.tagCounts()).find(tag => tag.key === 'new')?.noteIds.length).toBe(2);
    await notes.renameTag('new', 'NEW', [first.id, second.id]);
    expect((await notes.get(first.id))?.note.tags).toEqual(['NEW']);
  });
  it('rolls back every note if a bulk tag write fails', async () => {
    const one = await notes.create('One'); const two = await notes.create('Two');
    await notes.addTag(one.id, 'Old'); await notes.addTag(two.id, 'Old');
    const put = db.notes.put.bind(db.notes); let calls = 0;
    const original = db.notes.put;
    db.notes.put = ((...args: Parameters<typeof db.notes.put>) => ++calls === 2 ? Promise.reject(new Error('quota')) : put(...args)) as typeof db.notes.put;
    try { await expect(notes.renameTag('Old', 'New', [one.id, two.id])).rejects.toThrow(); }
    finally { db.notes.put = original; }
    expect((await notes.get(one.id))?.note.tags).toEqual(['Old']);
    expect((await notes.get(two.id))?.note.tags).toEqual(['Old']);
  });
  it('atomically renames collection labels across active notes and trash', async () => {
    const first = await notes.create('First'); const second = await notes.create('Second'); const third = await notes.create('Third');
    await notes.setCollection(first.id, 'Research'); await notes.setCollection(second.id, 'research');
    await notes.setCollection(third.id, 'Archive'); await notes.trash(second.id, second.rev);
    expect((await notes.collectionCounts()).find(item => item.key === 'research')?.noteIds).toHaveLength(2);
    await expect(notes.renameCollection('Research', 'Archive', [first.id, third.id])).rejects.toThrow('membership changed');
    await Promise.all([notes.renameCollection('Research', 'Archive', [first.id, second.id]), notes.save(first.id, first.rev, 'Edited', { type: 'doc' }, 'text')]);
    expect((await notes.get(first.id))?.note).toMatchObject({ title: 'Edited', collection: 'Archive' });
    expect((await notes.get(second.id))?.note.collection).toBe('Archive');
    expect((await notes.collectionCounts()).find(item => item.key === 'archive')?.noteIds).toHaveLength(3);
    await notes.renameCollection('archive', 'ARCHIVE', [first.id, second.id, third.id]);
    expect((await notes.get(first.id))?.note.collection).toBe('ARCHIVE');
  });
  it('rolls back a failed collection rename', async () => {
    const first = await notes.create('First'); const second = await notes.create('Second');
    await notes.setCollection(first.id, 'Before'); await notes.setCollection(second.id, 'Before');
    const put = db.notes.put.bind(db.notes); let calls = 0; const original = db.notes.put;
    db.notes.put = ((...args: Parameters<typeof db.notes.put>) => ++calls === 2 ? Promise.reject(new Error('quota')) : put(...args)) as typeof db.notes.put;
    try { await expect(notes.renameCollection('Before', 'After', [first.id, second.id])).rejects.toThrow(); }
    finally { db.notes.put = original; }
    expect((await notes.get(first.id))?.note.collection).toBe('Before');
    expect((await notes.get(second.id))?.note.collection).toBe('Before');
  });
  it('rolls back snapshot and metadata when a document cannot be cloned', async () => {
    const note = await notes.create();
    await expect(notes.save(note.id, note.rev, 'Bad', { callback: () => 1 }, 'bad')).rejects.toThrow();
    expect(await db.versions.count()).toBe(0);
    expect((await notes.get(note.id))?.note.rev).toBe(1);
    expect((await notes.get(note.id))?.body.plainText).toBe('');
  });
  it('coordinates daily creation across separate database connections', async () => {
    const otherDb = new BrainDatabase(db.name);
    try {
      const other = new NotesRepository(otherDb);
      const [first, second] = await Promise.all([notes.getOrCreateDaily('2026-12-07'), other.getOrCreateDaily('2026-12-07')]);
      expect(first.id).toBe(second.id);
      expect(await db.notes.count()).toBe(1);
    } finally {
      otherDb.close();
    }
  });
  it('only permanently deletes trashed notes and their bodies and versions', async () => {
    const note = await notes.create('Keep until confirmed');
    await expect(notes.deleteForever(note.id, note.rev)).rejects.toBeInstanceOf(NoteUnavailable);
    await notes.trash(note.id, note.rev);
    await notes.deleteForever(note.id, note.rev + 1);
    expect(await notes.get(note.id)).toBeUndefined();
    expect(await db.versions.count()).toBe(0);
  });
  it('empty trash removes trashed entries but leaves active entries untouched', async () => {
    const keep = await notes.create('Keep');
    const remove = await notes.create('Remove');
    await notes.trash(remove.id, remove.rev);
    expect(await notes.emptyTrash()).toBe(1);
    expect(await notes.get(remove.id)).toBeUndefined();
    expect((await notes.get(keep.id))?.note.title).toBe('Keep');
  });
});
