import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search } from 'lucide-react';
import { notes } from '../../database';
import type { SearchHit } from './searchIndex';
import type { Note } from '../../database/schema';

// Metadata updates do not change the content revision. Include both in the index key.
function indexKey(note: Note): string { return JSON.stringify([note.rev, note.tags ?? [], note.collection ?? '']); }
import type { SearchMessage, SearchReply } from './search.worker';

export function SearchPage({ onOpen }: { onOpen: (id: string) => void }) {
  const list = useLiveQuery(() => notes.list(), []);
  const worker = useRef<Worker | null>(null);
  const revisions = useRef(new Map<string, string>());
  const request = useRef(0);
  const currentQuery = useRef('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [progress, setProgress] = useState({ loaded: 0, total: 0, working: true });
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  function sendQuery() {
    if (!worker.current) return;
    const message: SearchMessage = { type: 'query', query: currentQuery.current, request: ++request.current };
    worker.current.postMessage(message);
  }
  useEffect(() => {
    const instance = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
    worker.current = instance;
    instance.onmessage = (event: MessageEvent<SearchReply>) => {
      if (event.data.error) setError(event.data.error);
      if (event.data.request === request.current) setHits(event.data.hits);
    };
    instance.onerror = () => setError('Search could not start. Try reopening this page.');
    // The worker starts empty when this component mounts.
    revisions.current.clear();
    inputRef.current?.focus();
    return () => { instance.terminate(); worker.current = null; };
  }, []);
  useEffect(() => {
    if (!list || !worker.current) return;
    let cancelled = false;
    const instance = worker.current;
    const active = new Set(list.map(note => note.id));
    for (const id of revisions.current.keys()) if (!active.has(id)) { instance.postMessage({ type: 'remove', id } satisfies SearchMessage); revisions.current.delete(id); }
    void (async () => {
      let loaded = 0;
      try {
        for (const note of list) {
          if (cancelled) return;
          if (revisions.current.get(note.id) !== indexKey(note)) {
            const record = await notes.get(note.id);
            if (cancelled) return;
            if (record && record.note.deletedAt === null && indexKey(record.note) === indexKey(note)) {
              instance.postMessage({ type: 'upsert', document: { id: note.id, title: note.title, body: record.body.plainText, tags: (note.tags ?? []).join(' '), collection: note.collection ?? '', updatedAt: note.updatedAt } } satisfies SearchMessage);
              revisions.current.set(note.id, indexKey(note));
            }
          }
          loaded++;
          if (loaded % 50 === 0) { setProgress({ loaded, total: list.length, working: true }); sendQuery(); await new Promise<void>(resolve => setTimeout(resolve, 0)); }
        }
        if (!cancelled) { setProgress({ loaded, total: list.length, working: false }); sendQuery(); }
      } catch { if (!cancelled) setError('Could not read notes for search. Your notes have not been changed.'); }
    })();
    return () => { cancelled = true; };
  }, [list]);
  function changeQuery(value: string) { currentQuery.current = value; setQuery(value); setError(''); sendQuery(); }
  return <section className="search-page"><div className="section-eyebrow">YOUR LIBRARY</div><h1>Search</h1><p className="section-intro">Find a thought, a phrase, or a beginning.</p>
    <label className="search-field"><Search size={20} aria-hidden="true"/><span className="sr-only">Search notes</span><input ref={inputRef} type="search" value={query} onChange={event => changeQuery(event.target.value)} placeholder="Search your notes…" /></label>
    <div className="search-meta" role="status">{progress.working ? `Preparing search · ${progress.loaded} of ${progress.total} notes` : query.trim() ? `${hits.length} ${hits.length === 1 ? 'result' : 'results'}${hits.length === 100 ? ' (first 100)' : ''}` : 'Search titles, note text, tags and collections'}</div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {!query.trim() ? <div className="search-empty"><h2>Find your way back.</h2><p>Search is private and runs on this device. Start with a word or a fragment.</p></div> : hits.length === 0 && !progress.working ? <div className="search-empty"><h2>No notes found.</h2><p>Try another word or a shorter phrase.</p></div> : <div className="search-results">{hits.map(hit => <button className="search-result" key={hit.id} onClick={() => onOpen(hit.id)}><strong>{hit.title}</strong><span>{hit.snippet || 'No additional text'}</span><time>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(hit.updatedAt)}</time></button>)}</div>}
  </section>;
}
