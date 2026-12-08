import Dexie, { type Table } from 'dexie';

/** Metadata intentionally excludes the document so lists do not load note bodies. */
export interface Note {
  id: string;
  title: string;
  excerpt: string;
  kind: 'note' | 'daily';
  dailyDate: string | null;
  /** Only active dailies have this key. IndexedDB does not index undefined keys. */
  activeDailyDate?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  rev: number;
  /** Absent on older records and equivalent to false. */
  favorite?: boolean;
  /** Pinned notes sort ahead of other active notes; absent means false. */
  pinned?: boolean;
  /** Locally scoped tags; absent means no tags. */
  tags?: string[];
  /** Captures awaiting processing; absent means not in the inbox. */
  inbox?: boolean;
  /** Explicit outgoing links to other notes, including temporarily unavailable targets. */
  links?: string[];
  /** Optional single collection label; collections do not exist without notes. */
  collection?: string;
}
export interface NoteBody {
  noteId: string;
  content: object;
  plainText: string;
  contentVersion: number;
}
export interface NoteVersion {
  id: string;
  noteId: string;
  title: string;
  content: object;
  plainText: string;
  createdAt: number;
  reason: 'edit' | 'trash' | 'restore';
}

export interface Attachment { id: string; noteId: string; name: string; mime: string; size: number; createdAt: number; }
export interface AttachmentData { id: string; bytes: Uint8Array; }

export interface MetaEntry { key: string; value: string | number; }
export interface SettingEntry { key: string; value: unknown; updatedAt: number; }

export class BrainDatabase extends Dexie {
  notes!: Table<Note, string>;
  noteBodies!: Table<NoteBody, string>;
  versions!: Table<NoteVersion, string>;
  settings!: Table<SettingEntry, string>;
  meta!: Table<MetaEntry, string>;
  attachments!: Table<Attachment, string>;
  attachmentData!: Table<AttachmentData, string>;
  constructor(name = 'second-brain-app-v1') {
    super(name);
    this.version(1).stores({
      notes: 'id, updatedAt, createdAt, deletedAt, kind, &activeDailyDate',
      noteBodies: 'noteId',
      versions: 'id, noteId, createdAt',
    });
    this.version(2).stores({ settings: 'key', meta: 'key' }).upgrade(async transaction => {
      await transaction.table('meta').put({ key: 'schemaVersion', value: 2 });
    });
    this.version(3).stores({ attachments: 'id, noteId', attachmentData: 'id' }).upgrade(async transaction => {
      await transaction.table('meta').put({ key: 'schemaVersion', value: 3 });
    });
  }
}
