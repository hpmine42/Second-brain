import { z } from 'zod';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { TableKit } from '@tiptap/extension-table';
import { BrainDatabase, type Note, type NoteBody, type NoteVersion } from './schema';
import { isSafeUrl } from '../utils/urls';
import { isCalendarDate } from './notes';
import { MAX_TAGS, MAX_TAG_LENGTH, validTags } from './tags';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const id = z.string().uuid();
const time = z.number().int().nonnegative().safe();
const title = z.string().max(100_000);
const text = z.string().max(5_000_000);
const noteV1Schema = z.object({ id, title, excerpt: z.string().max(180), kind: z.enum(['note', 'daily']), dailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), activeDailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), createdAt: time, updatedAt: time, deletedAt: time.nullable(), rev: z.number().int().positive().safe() }).strict();
const noteV2Schema = noteV1Schema.extend({ favorite: z.boolean().optional() });
const noteV3Schema = noteV2Schema.extend({ pinned: z.boolean().optional() });
const noteV4Schema = noteV3Schema.extend({ tags: z.array(z.string().max(MAX_TAG_LENGTH)).max(MAX_TAGS).refine(validTags).optional() });
const noteV5Schema = noteV4Schema.extend({ inbox: z.boolean().optional() });
const noteV6Schema = noteV5Schema.extend({ links: z.array(id).max(100).refine(links => new Set(links).size === links.length).optional() });
const bodySchema = z.object({ noteId: id, content: z.unknown(), plainText: text, contentVersion: z.literal(1) }).strict();
const versionSchema = z.object({ id, noteId: id, title, content: z.unknown(), plainText: text, createdAt: time, reason: z.enum(['edit', 'trash', 'restore']) }).strict();
const settingsSchema = z.object({ spellcheck: z.boolean() }).strict();
const backupFields = {
  format: z.literal('second-brain-backup'), schemaVersion: z.literal(2), appVersion: z.string().max(50), exportedAt: time,
  counts: z.object({ notes: z.number().int().nonnegative(), bodies: z.number().int().nonnegative(), versions: z.number().int().nonnegative() }).strict(),
  bodies: z.array(bodySchema).max(20_000), versions: z.array(versionSchema).max(200_000),
  settings: settingsSchema, theme: z.enum(['system', 'light', 'dark']),
  meta: z.array(z.object({ key: z.string().min(1).max(200), value: z.union([z.string().max(10_000), z.number().finite()]) }).strict()).max(1000),
};
const backupSchema = z.discriminatedUnion('formatVersion', [
  z.object({ ...backupFields, formatVersion: z.literal(1), notes: z.array(noteV1Schema).max(20_000) }).strict(),
  z.object({ ...backupFields, formatVersion: z.literal(2), notes: z.array(noteV2Schema).max(20_000) }).strict(),
  z.object({ ...backupFields, formatVersion: z.literal(3), notes: z.array(noteV3Schema).max(20_000) }).strict(),
  z.object({ ...backupFields, formatVersion: z.literal(4), notes: z.array(noteV4Schema).max(20_000) }).strict(),
  z.object({ ...backupFields, formatVersion: z.literal(5), notes: z.array(noteV5Schema).max(20_000) }).strict(),
  z.object({ ...backupFields, formatVersion: z.literal(6), notes: z.array(noteV6Schema).max(20_000) }).strict(),
]);
type ParsedBackup = z.infer<typeof backupSchema>;
export type Backup = Omit<ParsedBackup, 'bodies' | 'versions'> & { bodies: NoteBody[]; versions: NoteVersion[] };
const documentSchema = getSchema([StarterKit, TaskList, TaskItem.configure({ nested: true }), TableKit]);

/** Reject hostile keys and pathological nesting before recursive schema processing. */
function inspectJson(value: unknown): void {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  let visited = 0;
  while (stack.length) {
    const entry = stack.pop()!;
    if (++visited > 1_000_000 || entry.depth > 80) throw new Error('Backup is too complex to import safely.');
    if (entry.value === null || typeof entry.value !== 'object') continue;
    for (const [key, child] of Object.entries(entry.value)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error('Backup contains a forbidden field.');
      stack.push({ value: child, depth: entry.depth + 1 });
    }
  }
}
function validateDocument(value: unknown): object {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A note contains an invalid document.');
  try {
    const node = documentSchema.nodeFromJSON(value);
    if (node.type.name !== 'doc') throw new Error('Not a document');
    node.check();
    node.descendants(child => {
      for (const mark of child.marks) {
        if (mark.type.name === 'link' && (typeof mark.attrs.href !== 'string' || !isSafeUrl(mark.attrs.href))) throw new Error('Unsafe link');
      }
    });
    // Re-serialize through the editor schema to discard unrecognized attributes.
    const sanitized = node.toJSON() as object;
    const pending: object[] = [sanitized];
    while (pending.length) {
      const current = pending.pop()!;
      if ('type' in current && current.type === 'link' && 'attrs' in current && current.attrs && typeof current.attrs === 'object') {
        Object.assign(current.attrs, { target: '_blank', rel: 'noopener noreferrer' });
      }
      for (const child of Object.values(current)) if (child && typeof child === 'object') pending.push(child);
    }
    return sanitized;
  } catch { throw new Error('A note contains an invalid document or unsafe link.'); }
}

export function parseBackup(input: string): Backup {
  if (new TextEncoder().encode(input).byteLength > MAX_BACKUP_BYTES) throw new Error('Backup is larger than the 25 MB limit.');
  let raw: unknown;
  try { raw = JSON.parse(input) as unknown; } catch { throw new Error('This is not a valid JSON backup.'); }
  inspectJson(raw);
  if (raw && typeof raw === 'object' && 'schemaVersion' in raw && typeof raw.schemaVersion === 'number' && raw.schemaVersion > 2) throw new Error('This backup was created by a newer database version. Update the app before importing.');
  const result = backupSchema.safeParse(raw);
  if (!result.success) throw new Error('Backup format or contents are invalid or unsupported.');
  const data = result.data;
  if (data.counts.notes !== data.notes.length || data.counts.bodies !== data.bodies.length || data.counts.versions !== data.versions.length) throw new Error('Backup counts do not match its contents.');
  const noteIds = new Set<string>();
  const dailyDates = new Set<string>();
  for (const note of data.notes) {
    if ('links' in note && note.links?.includes(note.id)) throw new Error('Backup contains a self-link.');
    if (noteIds.has(note.id)) throw new Error('Backup contains duplicate note IDs.');
    noteIds.add(note.id);
    if (note.kind === 'note' && (note.dailyDate !== null || note.activeDailyDate !== undefined)) throw new Error('Backup contains invalid daily-note metadata.');
    if (note.dailyDate && !isCalendarDate(note.dailyDate)) throw new Error('Backup contains an invalid calendar date.');
    if (note.kind === 'daily' && (!note.dailyDate || (note.deletedAt === null ? note.activeDailyDate !== note.dailyDate : note.activeDailyDate !== undefined))) throw new Error('Backup contains invalid daily-note metadata.');
    if (note.activeDailyDate) { if (dailyDates.has(note.activeDailyDate)) throw new Error('Backup contains duplicate daily notes.'); dailyDates.add(note.activeDailyDate); }
  }
  const bodyIds = new Set<string>();
  const bodies = data.bodies.map(body => {
    if (!noteIds.has(body.noteId) || bodyIds.has(body.noteId)) throw new Error('Backup contains missing or duplicate note bodies.');
    bodyIds.add(body.noteId);
    return { ...body, content: validateDocument(body.content) };
  });
  if (bodyIds.size !== noteIds.size) throw new Error('Backup is missing a note body.');
  const versionIds = new Set<string>();
  const versions = data.versions.map(version => {
    if (!noteIds.has(version.noteId) || versionIds.has(version.id)) throw new Error('Backup contains invalid version references.');
    versionIds.add(version.id);
    return { ...version, content: validateDocument(version.content) };
  });
  return { ...data, bodies, versions };
}

export interface ImportResult { imported: number; copied: number; convertedDailies: number; }
export class BackupRepository {
  constructor(private readonly db: BrainDatabase) {}
  async export(theme: Backup['theme']): Promise<Backup> {
    return this.db.transaction('r', this.db.notes, this.db.noteBodies, this.db.versions, this.db.settings, this.db.meta, async () => {
      const [notes, bodies, versions, preference, meta] = await Promise.all([this.db.notes.toArray(), this.db.noteBodies.toArray(), this.db.versions.toArray(), this.db.settings.get('preferences'), this.db.meta.toArray()]);
      const settings = settingsSchema.safeParse(preference?.value ?? { spellcheck: true });
      if (!settings.success) throw new Error('Settings are invalid; fix them before exporting.');
      const backup = { format: 'second-brain-backup', formatVersion: 6, schemaVersion: 2, appVersion: '0.1.0', exportedAt: Date.now(), counts: { notes: notes.length, bodies: bodies.length, versions: versions.length }, notes, bodies, versions, settings: settings.data, theme, meta };
      // Check our own output too: a damaged local database should not yield an apparently valid backup.
      return parseBackup(JSON.stringify(backup));
    });
  }
  async lastExportStarted(): Promise<number | null> {
    const entry = await this.db.meta.get('lastExportStarted');
    return typeof entry?.value === 'number' ? entry.value : null;
  }
  async markExportStarted(): Promise<void> {
    await this.db.meta.put({ key: 'lastExportStarted', value: Date.now() });
  }
  /** Never overwrite existing notes: ID conflicts become copies, in one atomic transaction. */
  async importCopies(backup: Backup): Promise<ImportResult> {
    const data = parseBackup(JSON.stringify(backup));
    return this.db.transaction('rw', this.db.notes, this.db.noteBodies, this.db.versions, this.db.settings, async () => {
      let copied = 0, convertedDailies = 0;
      const mapping = new Map<string, string>();
      // Resolve every ID before writing links so copied notes point to copied targets.
      for (const item of data.notes) {
        const collision = await this.db.notes.get(item.id);
        if (collision) copied++;
        mapping.set(item.id, collision ? crypto.randomUUID() : item.id);
      }
      const missing = new Map<string, string>();
      for (const item of data.notes) {
        const withLinks = item as typeof item & { links?: string[] | undefined };
        for (const target of withLinks.links ?? []) {
          if (!mapping.has(target) && !missing.has(target)) {
            // Preserve broken links as broken rather than connecting to an unrelated local note.
            missing.set(target, await this.db.notes.get(target) ? crypto.randomUUID() : target);
          }
        }
      }
      for (const item of data.notes) {
        const newId = mapping.get(item.id)!;
        const { activeDailyDate, favorite, pinned, tags, inbox, links, ...rest } = item as typeof item & { favorite?: boolean | undefined; pinned?: boolean | undefined; tags?: string[] | undefined; inbox?: boolean | undefined; links?: string[] | undefined };
        let note: Note = { ...rest, id: newId, ...(activeDailyDate === undefined ? {} : { activeDailyDate }), ...(favorite === undefined ? {} : { favorite }), ...(pinned === undefined ? {} : { pinned }), ...(tags === undefined ? {} : { tags }), ...(inbox === undefined ? {} : { inbox }), ...(links === undefined ? {} : { links: links.map(target => mapping.get(target) ?? missing.get(target)!) }) };
        if (note.activeDailyDate && await this.db.notes.where('activeDailyDate').equals(note.activeDailyDate).first()) {
          note = { ...note, kind: 'note', dailyDate: null };
          delete note.activeDailyDate;
          convertedDailies++;
        }
        await this.db.notes.add(note);
      }
      for (const body of data.bodies) await this.db.noteBodies.add({ ...body, noteId: mapping.get(body.noteId)! });
      for (const version of data.versions) {
        const newVersionId = await this.db.versions.get(version.id) ? crypto.randomUUID() : version.id;
        await this.db.versions.add({ ...version, id: newVersionId, noteId: mapping.get(version.noteId)! });
      }
      if (!await this.db.settings.get('preferences')) await this.db.settings.add({ key: 'preferences', value: data.settings, updatedAt: Date.now() });
      return { imported: data.notes.length, copied, convertedDailies };
    });
  }
}
