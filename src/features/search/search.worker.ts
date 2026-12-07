import { SearchIndex, type SearchDocument, type SearchHit } from './searchIndex';
export type SearchMessage = { type: 'upsert'; document: SearchDocument } | { type: 'remove'; id: string } | { type: 'query'; query: string; request: number };
export interface SearchReply { request: number; hits: SearchHit[]; error?: string; }
const index = new SearchIndex();
self.onmessage = (event: MessageEvent<SearchMessage>) => {
  const message = event.data;
  try {
    if (message.type === 'upsert') index.upsert(message.document);
    else if (message.type === 'remove') index.remove(message.id);
    else self.postMessage({ request: message.request, hits: index.search(message.query) } satisfies SearchReply);
  } catch {
    if (message.type === 'query') self.postMessage({ request: message.request, hits: [], error: 'Search could not process this query.' } satisfies SearchReply);
    else self.postMessage({ request: -1, hits: [], error: 'Search could not index a note. Try reopening search.' } satisfies SearchReply);
  }
};
