import { MAX_TAGS, normalizeTag, tagKey } from './tags';
import { BrainDatabase, type Note, type NoteBody, type NoteVersion } from './schema';

export class RevisionConflict extends Error {
  constructor() { super('This note changed in another window. Your draft has not been saved.'); this.name = 'RevisionConflict'; }
}
export class DailyDateConflict extends Error {
  constructor() { super('An active daily note already exists for this date.'); this.name = 'DailyDateConflict'; }
}
export class NoteUnavailable extends Error {
  constructor() { super('This note no longer exists or is in the trash.'); this.name = 'NoteUnavailable'; }
}
const emptyDocument = () => ({ type: 'doc', content: [{ type: 'paragraph' }] });

export class NotesRepository {
  constructor(private readonly db: BrainDatabase) {}

  async create(title = ''): Promise<Note> {
    const now = Date.now();
    const note: Note = { id: crypto.randomUUID(), title, excerpt: '', kind: 'note', dailyDate: null, createdAt: now, updatedAt: now, deletedAt: null, rev: 1 };
    await this.db.transaction('rw', this.db.notes, this.db.noteBodies, async () => {
      await this.db.notes.add(note);
      await this.db.noteBodies.add({ noteId: note.id, content: emptyDocument(), plainText: '', contentVersion: 1 });
    });
    return note;
  }

  async createFromDraft(title: string, content: object, plainText: string, options: { inbox?: boolean } = {}): Promise<Note> {
    const now = Date.now();
    const note: Note = { id: crypto.randomUUID(), title, excerpt: plainText.slice(0, 180), kind: 'note', dailyDate: null, createdAt: now, updatedAt: now, deletedAt: null, rev: 1, ...(options.inbox ? { inbox: true } : {}) };
    await this.db.transaction('rw', this.db.notes, this.db.noteBodies, async () => {
      await this.db.notes.add(note);
      await this.db.noteBodies.add({ noteId: note.id, content, plainText, contentVersion: 1 });
    });
    return note;
  }

  /** A unique IndexedDB index and transaction serialize get-or-create across tabs. */
  async getOrCreateDaily(date: string): Promise<Note> {
    if (!isCalendarDate(date)) throw new Error('Expected a valid calendar date in YYYY-MM-DD format.');
    return this.db.transaction('rw', this.db.notes, this.db.noteBodies, async () => {
      const existing = await this.db.notes.where('activeDailyDate').equals(date).first();
      if (existing) return existing;
      const now = Date.now();
      const note: Note = { id: crypto.randomUUID(), title: date, excerpt: '', kind: 'daily', dailyDate: date, activeDailyDate: date, createdAt: now, updatedAt: now, deletedAt: null, rev: 1 };
      await this.db.notes.add(note);
      await this.db.noteBodies.add({ noteId: note.id, content: emptyDocument(), plainText: '', contentVersion: 1 });
      return note;
    });
  }

  async get(id: string): Promise<{ note: Note; body: NoteBody } | undefined> {
    return this.db.transaction('r', this.db.notes, this.db.noteBodies, async () => {
      const note = await this.db.notes.get(id);
      const body = await this.db.noteBodies.get(id);
      return note && body ? { note, body } : undefined;
    });
  }

  /** Read metadata and bodies from one snapshot, preserving order and missing entries. */
  async getMany(ids: string[]): Promise<({ note: Note; body: NoteBody } | undefined)[]> {
    if (ids.length === 0) return [];
    return this.db.transaction('r', this.db.notes, this.db.noteBodies, async () => {
      const [metadata, bodies] = await Promise.all([this.db.notes.bulkGet(ids), this.db.noteBodies.bulkGet(ids)]);
      return ids.map((_, index) => {
        const note = metadata[index], body = bodies[index];
        return note && body ? { note, body } : undefined;
      });
    });
  }

  async list(): Promise<Note[]> {
    return (await this.db.notes.orderBy('updatedAt').reverse().toArray()).filter(note => note.deletedAt === null).sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }

  /** Favorite is independent of document revisions: concurrent edits retain this metadata. */
  async toggleFavorite(id: string): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...note, favorite: !note.favorite };
      await this.db.notes.put(updated);
      return updated;
    });
  }

  /** Pin state is independent of document revisions, just like favorites. */
  async togglePinned(id: string): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...note, pinned: !note.pinned };
      await this.db.notes.put(updated);
      return updated;
    });
  }

  /** Mutate one label against the latest record, so independent tabs do not replace each other's tags. */
  async addTag(id: string, value: string): Promise<Note> {
    const tag = normalizeTag(value);
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const tags = note.tags ?? [];
      if (tags.some(existing => tagKey(existing) === tagKey(tag))) throw new Error('This note already has that tag.');
      if (tags.length >= MAX_TAGS) throw new Error(`A note can have at most ${MAX_TAGS} tags.`);
      const updated = { ...note, tags: [...tags, tag] };
      await this.db.notes.put(updated);
      return updated;
    });
  }
  async removeTag(id: string, value: string): Promise<Note> {
    const key = tagKey(normalizeTag(value));
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...note, tags: (note.tags ?? []).filter(tag => tagKey(tag) !== key) };
      await this.db.notes.put(updated);
      return updated;
    });
  }

  /** Count labels across active and trashed notes; labels remain per-note metadata. */
  async tagCounts(): Promise<{ key: string; label: string; noteIds: string[] }[]> {
    const counts = new Map<string, { key: string; label: string; noteIds: string[] }>();
    for (const note of await this.db.notes.toArray()) for (const tag of note.tags ?? []) {
      const key = tagKey(tag);
      const found = counts.get(key);
      if (found) found.noteIds.push(note.id); else counts.set(key, { key, label: tag, noteIds: [note.id] });
    }
    return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label));
  }

  /** Confirmed bulk rename; all writes commit together and preserve current document revisions. */
  async renameTag(from: string, to: string, expectedIds: string[]): Promise<number> {
    const oldKey = tagKey(normalizeTag(from));
    const replacement = normalizeTag(to);
    const newKey = tagKey(replacement);
    return this.db.transaction('rw', this.db.notes, async () => {
      const affected = (await this.db.notes.toArray()).filter(note => note.tags?.some(tag => tagKey(tag) === oldKey));
      const actual = affected.map(note => note.id).sort();
      const expected = [...expectedIds].sort();
      if (!actual.length || actual.length !== expected.length || actual.some((id, index) => id !== expected[index])) throw new Error('The tag list changed; review the new count and try again.');
      for (const note of affected) {
        const tags = note.tags ?? [];
        const existing = oldKey !== newKey && tags.some(tag => tagKey(tag) === newKey);
        const updated = tags.flatMap(tag => tagKey(tag) === oldKey ? (existing ? [] : [replacement]) : [tag]);
        await this.db.notes.put({ ...note, tags: updated });
      }
      return affected.length;
    });
  }

  /** Collection labels are per-note metadata; include trash in management previews. */
  async collectionCounts(): Promise<{ key: string; label: string; noteIds: string[] }[]> {
    const counts = new Map<string, { key: string; label: string; noteIds: string[] }>();
    for (const note of await this.db.notes.toArray()) {
      if (!note.collection) continue;
      const key = tagKey(note.collection);
      const found = counts.get(key);
      if (found) found.noteIds.push(note.id); else counts.set(key, { key, label: note.collection, noteIds: [note.id] });
    }
    return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label));
  }

  /** Verify the confirmed membership and rename all collection labels atomically. */
  async renameCollection(from: string, to: string, expectedIds: string[]): Promise<number> {
    const oldKey = tagKey(normalizeTag(from));
    const replacement = normalizeTag(to);
    return this.db.transaction('rw', this.db.notes, async () => {
      const affected = (await this.db.notes.toArray()).filter(note => note.collection && tagKey(note.collection) === oldKey);
      const actual = affected.map(note => note.id).sort();
      const expected = [...expectedIds].sort();
      if (!actual.length || actual.length !== expected.length || actual.some((id, index) => id !== expected[index])) throw new Error('The collection membership changed; review and try again.');
      for (const note of affected) await this.db.notes.put({ ...note, collection: replacement });
      return affected.length;
    });
  }

  /** Set inbox state on the latest record, independently of concurrent content edits. */
  async setInbox(id: string, inbox: boolean): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...note, inbox };
      await this.db.notes.put(updated);
      return updated;
    });
  }

  /** Link metadata is stored transactionally and does not change document revisions. */
  async addLink(sourceId: string, targetId: string): Promise<Note> {
    if (sourceId === targetId) throw new Error('A note cannot link to itself.');
    return this.db.transaction('rw', this.db.notes, async () => {
      const source = await this.db.notes.get(sourceId);
      const target = await this.db.notes.get(targetId);
      if (!source || source.deletedAt !== null || !target || target.deletedAt !== null) throw new NoteUnavailable();
      const links = source.links ?? [];
      if (links.includes(targetId)) throw new Error('This link already exists.');
      if (links.length >= 100) throw new Error('A note can have at most 100 links.');
      const updated = { ...source, links: [...links, targetId] };
      await this.db.notes.put(updated);
      return updated;
    });
  }
  async removeLink(sourceId: string, targetId: string): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, async () => {
      const source = await this.db.notes.get(sourceId);
      if (!source || source.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...source, links: (source.links ?? []).filter(id => id !== targetId) };
      await this.db.notes.put(updated);
      return updated;
    });
  }

  async setCollection(id: string, name: string | null): Promise<Note> {
    const collection = name === null ? null : normalizeTag(name);
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      const updated = { ...note };
      if (collection === null) delete updated.collection;
      else updated.collection = collection;
      await this.db.notes.put(updated);
      return updated;
    });
  }

  async listVersions(id: string): Promise<NoteVersion[]> {
    return (await this.db.versions.where('noteId').equals(id).toArray()).sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  }

  async listTrash(): Promise<Note[]> {
    return (await this.db.notes.orderBy('updatedAt').reverse().toArray()).filter(note => note.deletedAt !== null);
  }

  /** Reject stale writes instead of silently discarding another window's changes. */
  async save(id: string, expectedRev: number, title: string, content: object, plainText: string): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, this.db.noteBodies, this.db.versions, async () => {
      const note = await this.db.notes.get(id);
      const oldBody = await this.db.noteBodies.get(id);
      if (!note || !oldBody || note.deletedAt !== null) throw new NoteUnavailable();
      if (note.rev !== expectedRev) throw new RevisionConflict();
      const versions = await this.db.versions.where('noteId').equals(id).toArray();
      versions.sort((a, b) => b.createdAt - a.createdAt);
      if (!versions[0] || Date.now() - versions[0].createdAt >= 180_000) {
        await this.snapshot(note, oldBody, 'edit');
        if (versions.length >= 50) await this.db.versions.bulkDelete(versions.slice(49).map(version => version.id));
      }
      const updated: Note = { ...note, title, excerpt: plainText.slice(0, 180), updatedAt: Date.now(), rev: note.rev + 1 };
      await this.db.noteBodies.put({ noteId: id, content, plainText, contentVersion: 1 });
      await this.db.notes.put(updated);
      return updated;
    });
  }

  async trash(id: string, expectedRev: number): Promise<void> {
    await this.db.transaction('rw', this.db.notes, this.db.noteBodies, this.db.versions, async () => {
      const note = await this.db.notes.get(id);
      const body = await this.db.noteBodies.get(id);
      if (!note || !body || note.deletedAt !== null) throw new NoteUnavailable();
      if (note.rev !== expectedRev) throw new RevisionConflict();
      await this.snapshot(note, body, 'trash');
      const trashed = { ...note, deletedAt: Date.now(), updatedAt: Date.now(), rev: note.rev + 1 };
      delete trashed.activeDailyDate;
      await this.db.notes.put(trashed);
    });
  }

  async restore(id: string, expectedRev: number, mode: 'original' | 'regular' = 'original'): Promise<Note> {
    return this.db.transaction('rw', this.db.notes, async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt === null) throw new NoteUnavailable();
      if (note.rev !== expectedRev) throw new RevisionConflict();
      if (mode === 'regular' && note.kind !== 'daily') throw new Error('Only daily notes can be converted.');
      if (mode === 'original' && note.kind === 'daily' && note.dailyDate && await this.db.notes.where('activeDailyDate').equals(note.dailyDate).first()) throw new DailyDateConflict();
      const restored: Note = { ...note, ...(mode === 'regular' ? { kind: 'note' as const, dailyDate: null } : {}), deletedAt: null, updatedAt: Date.now(), rev: note.rev + 1 };
      if (restored.kind === 'daily' && restored.dailyDate) restored.activeDailyDate = restored.dailyDate;
      await this.db.notes.put(restored);
      return restored;
    });
  }

  async deleteForever(id: string, expectedRev: number): Promise<void> {
    await this.db.transaction('rw', [this.db.notes, this.db.noteBodies, this.db.versions, this.db.attachments, this.db.attachmentData], async () => {
      const note = await this.db.notes.get(id);
      if (!note || note.deletedAt === null) throw new NoteUnavailable();
      if (note.rev !== expectedRev) throw new RevisionConflict();
      await this.db.versions.where('noteId').equals(id).delete();
      const attachments = await this.db.attachments.where('noteId').equals(id).primaryKeys();
      await this.db.attachmentData.bulkDelete(attachments);
      await this.db.attachments.bulkDelete(attachments);
      await this.db.noteBodies.delete(id);
      await this.db.notes.delete(id);
    });
  }

  async emptyTrash(): Promise<number> {
    return this.db.transaction('rw', [this.db.notes, this.db.noteBodies, this.db.versions, this.db.attachments, this.db.attachmentData], async () => {
      const trashed = (await this.db.notes.toArray()).filter(note => note.deletedAt !== null);
      const ids = trashed.map(note => note.id);
      if (ids.length) {
        await this.db.versions.where('noteId').anyOf(ids).delete();
        const attachments = await this.db.attachments.where('noteId').anyOf(ids).primaryKeys();
        await this.db.attachmentData.bulkDelete(attachments);
        await this.db.attachments.bulkDelete(attachments);
        await this.db.noteBodies.bulkDelete(ids);
        await this.db.notes.bulkDelete(ids);
      }
      return ids.length;
    });
  }

  async restoreVersion(id: string, versionId: string, expectedRev: number): Promise<{ note: Note; body: NoteBody }> {
    return this.db.transaction('rw', this.db.notes, this.db.noteBodies, this.db.versions, async () => {
      const note = await this.db.notes.get(id);
      const body = await this.db.noteBodies.get(id);
      const version = await this.db.versions.get(versionId);
      if (!note || !body || note.deletedAt !== null || !version || version.noteId !== id) throw new NoteUnavailable();
      if (note.rev !== expectedRev) throw new RevisionConflict();
      await this.snapshot(note, body, 'restore');
      const updated: Note = { ...note, title: version.title, excerpt: version.plainText.slice(0, 180), updatedAt: Date.now(), rev: note.rev + 1 };
      const restoredBody: NoteBody = { noteId: id, content: version.content, plainText: version.plainText, contentVersion: 1 };
      await this.db.noteBodies.put(restoredBody);
      await this.db.notes.put(updated);
      return { note: updated, body: restoredBody };
    });
  }

  private async snapshot(note: Note, body: NoteBody, reason: NoteVersion['reason']): Promise<void> {
    await this.db.versions.add({ id: crypto.randomUUID(), noteId: note.id, title: note.title, content: body.content, plainText: body.plainText, createdAt: Date.now(), reason });
  }
}

export function localDate(date: Date): string {
  return [date.getFullYear().toString().padStart(4, '0'), (date.getMonth() + 1).toString().padStart(2, '0'), date.getDate().toString().padStart(2, '0')].join('-');
}

export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
