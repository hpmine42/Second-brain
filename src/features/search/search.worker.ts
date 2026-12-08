import { SearchIndex, type SearchDocument, type SearchHit } from './searchIndex';
export type SearchMessage = { type: 'upsert-batch'; documents: SearchDocument[] } | { type: 'remove'; id: string } | { type: 'query'; query: string; request: number };
export interface SearchReply { request: number; hits: SearchHit[]; error?: string; }
const index = new SearchIndex();
self.onmessage = (event: MessageEvent<SearchMessage>) => {
  const message = event.data;
  try {
    if (message.type === 'upsert-batch') {
      let failed = false;
      for (const document of message.documents) { try { index.upsert(document); } catch { failed = true; } }
      if (failed) self.postMessage({ request: -1, hits: [], error: 'Eine Notiz konnte nicht für die Suche erfasst werden. Öffne die Suche erneut.' } satisfies SearchReply);
    }
    else if (message.type === 'remove') index.remove(message.id);
    else self.postMessage({ request: message.request, hits: index.search(message.query) } satisfies SearchReply);
  } catch {
    if (message.type === 'query') self.postMessage({ request: message.request, hits: [], error: 'Diese Suche konnte nicht verarbeitet werden.' } satisfies SearchReply);
    else self.postMessage({ request: -1, hits: [], error: 'Eine Notiz konnte nicht für die Suche erfasst werden. Öffne die Suche erneut.' } satisfies SearchReply);
  }
};
