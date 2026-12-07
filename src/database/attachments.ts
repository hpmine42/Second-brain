import { BrainDatabase, type Attachment } from './schema';
import { NoteUnavailable } from './notes';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_NOTE = 20;
export function validAttachmentName(name: string): boolean {
  return name.length > 0 && name.length <= 200 && name !== '.' && name !== '..' && !Array.from(name).some(c => { const n = c.codePointAt(0)!; return c === '/' || c === '\\' || n < 32 || (n >= 127 && n <= 159); });
}
export function encodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
}
export function decodeBytes(value: string, size: number): Uint8Array {
  if (size > MAX_ATTACHMENT_BYTES || value.length !== 4 * Math.ceil(size / 3)) throw new Error('Invalid attachment data.');
  let binary: string;
  try { binary = atob(value); } catch { throw new Error('Invalid attachment data.'); }
  if (binary.length !== size) throw new Error('Invalid attachment data.');
  const result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  if (encodeBytes(result) !== value) throw new Error('Invalid attachment data.');
  return result;
}
export class AttachmentRepository {
  constructor(private readonly db: BrainDatabase) {}
  async list(noteId: string): Promise<Attachment[]> { return this.db.attachments.where('noteId').equals(noteId).sortBy('createdAt'); }
  async add(noteId: string, name: string, mime: string, bytes: Uint8Array): Promise<Attachment> {
    if (!validAttachmentName(name)) throw new Error('Use a filename of 1–200 characters without path or control characters.');
    if (bytes.byteLength > MAX_ATTACHMENT_BYTES) throw new Error('Each attachment must be 5 MB or smaller.');
    if (mime.length > 120 || /[^\x20-\x7e]/.test(mime)) throw new Error('Invalid file type.');
    const file: Attachment = { id: crypto.randomUUID(), noteId, name, mime, size: bytes.byteLength, createdAt: Date.now() };
    await this.db.transaction('rw', [this.db.notes, this.db.attachments, this.db.attachmentData], async () => {
      const note = await this.db.notes.get(noteId);
      if (!note || note.deletedAt !== null) throw new NoteUnavailable();
      if (await this.db.attachments.where('noteId').equals(noteId).count() >= MAX_ATTACHMENTS_PER_NOTE) throw new Error('A note can have at most 20 attachments.');
      await this.db.attachments.add(file);
      await this.db.attachmentData.add({ id: file.id, bytes: new Uint8Array(bytes) });
    });
    return file;
  }
  async get(noteId: string, id: string): Promise<{ file: Attachment; bytes: Uint8Array }> {
    return this.db.transaction('r', [this.db.notes, this.db.attachments, this.db.attachmentData], async () => {
      const note = await this.db.notes.get(noteId);
      const file = await this.db.attachments.get(id);
      const data = await this.db.attachmentData.get(id);
      if (!note || note.deletedAt !== null || !file || file.noteId !== noteId || !data || !(data.bytes instanceof Uint8Array) || data.bytes.byteLength !== file.size) throw new Error('Attachment is unavailable or damaged.');
      return { file, bytes: data.bytes };
    });
  }
  async remove(noteId: string, id: string): Promise<void> {
    await this.db.transaction('rw', [this.db.notes, this.db.attachments, this.db.attachmentData], async () => {
      const note = await this.db.notes.get(noteId);
      const file = await this.db.attachments.get(id);
      if (!note || note.deletedAt !== null || !file || file.noteId !== noteId) throw new NoteUnavailable();
      await this.db.attachmentData.delete(id); await this.db.attachments.delete(id);
    });
  }
}
