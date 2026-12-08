import MiniSearch from 'minisearch';
export interface SearchDocument { id: string; title: string; body: string; tags?: string; collection?: string; updatedAt: number; }
export interface SearchHit { id: string; title: string; snippet: string; updatedAt: number; }
export class SearchIndex {
  private readonly documents = new Map<string, SearchDocument>();
  private readonly index = new MiniSearch<SearchDocument>({ fields: ['title', 'body', 'tags', 'collection'], searchOptions: { prefix: true, fuzzy: 0.2, boost: { title: 4, body: 1, tags: 3, collection: 2 } } });
  upsert(document: SearchDocument): void {
    if (this.index.has(document.id)) this.index.discard(document.id);
    this.documents.set(document.id, document);
    this.index.add(document);
  }
  remove(id: string): void { if (this.index.has(id)) this.index.discard(id); this.documents.delete(id); }
  search(query: string): SearchHit[] {
    const trimmed = query.trim();
    if (!trimmed) return [];
    return this.index.search(trimmed).slice(0, 100).flatMap(result => {
      const document = this.documents.get(String(result.id));
      if (!document) return [];
      const body = document.body.replace(/\s+/g, ' ').trim();
      const term = trimmed.toLocaleLowerCase().split(/\s+/)[0] ?? '';
      const position = body.toLocaleLowerCase().indexOf(term);
      const start = position > 50 ? position - 50 : 0;
      const snippet = `${start ? '…' : ''}${body.slice(start, start + 150)}${body.length > start + 150 ? '…' : ''}`;
      return [{ id: document.id, title: document.title.trim() || document.body.split('\n').find(line => line.trim())?.trim() || 'Unbenannte Notiz', snippet, updatedAt: document.updatedAt }];
    });
  }
}
