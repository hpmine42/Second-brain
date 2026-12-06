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

export class BrainDatabase extends Dexie {
  notes!: Table<Note, string>;
  noteBodies!: Table<NoteBody, string>;
  versions!: Table<NoteVersion, string>;
  constructor(name = 'second-brain-app-v1') {
    super(name);
    this.version(1).stores({
      notes: 'id, updatedAt, createdAt, deletedAt, kind, &activeDailyDate',
      noteBodies: 'noteId',
      versions: 'id, noteId, createdAt',
    });
  }
}
