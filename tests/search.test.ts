import { describe, expect, it } from 'vitest';
import { SearchIndex } from '../src/features/search/searchIndex';
describe('local search index', () => {
  it('finds title and body terms with prefix and typo tolerance', () => {
    const index = new SearchIndex();
    index.upsert({ id: 'a', title: 'Garden ideas', body: 'Grow tomatoes in summer', updatedAt: 1 });
    index.upsert({ id: 'b', title: 'Kitchen', body: 'Garden notes and recipes', updatedAt: 2 });
    expect(index.search('garden')[0]?.id).toBe('a');
    expect(index.search('tomat')[0]?.id).toBe('a');
    expect(index.search('gardn').map(hit => hit.id)).toContain('a');
  });
  it('updates and removes indexed notes without retaining stale results', () => {
    const index = new SearchIndex();
    index.upsert({ id: 'a', title: 'Alpha', body: 'first', updatedAt: 1 });
    index.upsert({ id: 'a', title: 'Beta', body: 'second', updatedAt: 2 });
    expect(index.search('alpha')).toEqual([]);
    expect(index.search('second')[0]?.id).toBe('a');
    index.remove('a');
    expect(index.search('beta')).toEqual([]);
    expect(index.search(' ')).toEqual([]);
  });
  it('finds tags and collections and removes stale metadata on updates', () => {
    const index = new SearchIndex();
    index.upsert({ id: 'a', title: 'Thought', body: '', tags: 'botany flowers', collection: 'Research', updatedAt: 1 });
    expect(index.search('botany')[0]?.id).toBe('a');
    expect(index.search('research')[0]?.id).toBe('a');
    index.upsert({ id: 'a', title: 'Thought', body: '', tags: 'astronomy', collection: 'Personal', updatedAt: 1 });
    expect(index.search('botany')).toEqual([]);
    expect(index.search('research')).toEqual([]);
    expect(index.search('astronomy')[0]?.id).toBe('a');
    expect(index.search('personal')[0]?.id).toBe('a');
  });
  it('returns bounded results for a synthetic 5000-note index', () => {
    const index = new SearchIndex();
    for (let i = 0; i < 5000; i++) index.upsert({ id: String(i), title: `Library item ${i}`, body: `Synthetic knowledge record ${i}`, updatedAt: i });
    const start = performance.now();
    const hits = index.search('knowledge');
    expect(hits).toHaveLength(100);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
