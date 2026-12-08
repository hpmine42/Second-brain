import type { Note } from '../../database/schema';
import { tagKey } from '../../database/tags';

export interface RelatedNote { note: Note; sharedTags: string[]; sharedCollection: string | null; }
/** Local metadata only: suggestions are not links and never modify the library. */
export function relatedNotes(source: Note, notes: Note[], limit = 5): RelatedNote[] {
  const sourceTags = new Map((source.tags ?? []).map(tag => [tagKey(tag), tag]));
  return notes.flatMap(note => {
    if (note.deletedAt !== null || note.id === source.id || source.links?.includes(note.id) || note.links?.includes(source.id)) return [];
    const sharedTags = (note.tags ?? []).flatMap(tag => { const shared = sourceTags.get(tagKey(tag)); return shared === undefined ? [] : [shared]; });
    const sharedCollection = source.collection && note.collection && tagKey(source.collection) === tagKey(note.collection) ? source.collection : null;
    return sharedTags.length || sharedCollection ? [{ note, sharedTags, sharedCollection }] : [];
  }).sort((a, b) => (b.sharedTags.length + Number(Boolean(b.sharedCollection))) - (a.sharedTags.length + Number(Boolean(a.sharedCollection))) || b.note.updatedAt - a.note.updatedAt || a.note.id.localeCompare(b.note.id)).slice(0, limit);
}
