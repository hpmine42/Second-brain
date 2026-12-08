import { describe, expect, it } from 'vitest';
import type { Note } from '../src/database/schema';
import { relatedNotes } from '../src/features/links/relatedNotes';
function note(id: string, fields: Partial<Note> = {}): Note {
  return { id, title: id, excerpt: '', kind: 'note', dailyDate: null, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, ...fields };
}
describe('related notes', () => {
  it('ranks active unlinked notes by shared case-insensitive metadata and explains matches', () => {
    const source = note('s', { tags: ['Plants', 'Ideas'], collection: 'Work', links: ['linked'] });
    const matches = relatedNotes(source, [source, note('linked', { tags: ['Plants'] }), note('backlink', { tags: ['Plants'], links: ['s'] }), note('trash', { tags: ['Plants'], deletedAt: 1 }), note('none'), note('one', { tags: ['plants'], updatedAt: 5 }), note('two', { tags: ['IDEAS', 'plants'], collection: 'work' }), note('newer', { collection: 'WORK', updatedAt: 7 })]);
    expect(matches.map(match => match.note.id)).toEqual(['two', 'newer', 'one']);
    expect(matches[0]?.sharedTags).toEqual(['Ideas', 'Plants']);
    expect(matches[0]?.sharedCollection).toBe('Work');
    expect(relatedNotes(source, [note('one', { tags: ['plants'] }), note('two', { tags: ['ideas'] })], 1)).toHaveLength(1);
  });
  it('does not suggest unrelated notes or match missing collections', () => {
    expect(relatedNotes(note('s'), [note('x')])).toEqual([]);
  });
});
