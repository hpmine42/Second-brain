import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search } from 'lucide-react';
import { notes } from '../../database';
import type { SearchDocument, SearchHit } from './searchIndex';
import type { Note } from '../../database/schema';

// Metadata updates do not change the content revision. Include both in the index key.
function indexKey(note: Note): string { return JSON.stringify([note.rev, note.tags ?? [], note.collection ?? '']); }
import type { SearchMessage, SearchReply } from './search.worker';

export function SearchPage({ onOpen, autoFocus = true }: { onOpen: (id: string) => void; autoFocus?: boolean }) {
  const list = useLiveQuery(() => notes.list(), []);
  const worker = useRef<Worker | null>(null);
  const revisions = useRef(new Map<string, string>());
  const request = useRef(0);
  const currentQuery = useRef('');
  const readingComplete = useRef(false);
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
      if (event.data.request === request.current) {
        setHits(event.data.hits);
        if (readingComplete.current) setProgress(previous => ({ ...previous, working: false }));
      }
    };
    instance.onerror = () => setError('Die Suche konnte nicht gestartet werden. Öffne sie erneut.');
    // The worker starts empty when this component mounts.
    revisions.current.clear();
    return () => { instance.terminate(); worker.current = null; };
  }, []);
  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);
  useEffect(() => {
    if (!list || !worker.current) return;
    let cancelled = false;
    readingComplete.current = false;
    const instance = worker.current;
    const active = new Set(list.map(note => note.id));
    for (const id of revisions.current.keys()) if (!active.has(id)) { instance.postMessage({ type: 'remove', id } satisfies SearchMessage); revisions.current.delete(id); }
    void (async () => {
      let loaded = 0;
      try {
        // Small batches bound each read while avoiding a transaction per note. Worker
        // messages are ordered; the final query reply acts as an indexing barrier.
        const batchSize = 32;
        for (let offset = 0; offset < list.length; offset += batchSize) {
          if (cancelled) return;
          const batch = list.slice(offset, offset + batchSize);
          const changed = batch.filter(note => revisions.current.get(note.id) !== indexKey(note));
          const records = await notes.getMany(changed.map(note => note.id));
          if (cancelled) return;
          const documents: SearchDocument[] = [];
          for (let i = 0; i < changed.length; i++) {
            const note = changed[i]!, record = records[i];
            if (!record) { setError('Eine Notiz konnte für die Suche nicht gelesen werden. Deine Notizen sind unverändert.'); continue; }
            if (record.note.deletedAt === null && indexKey(record.note) === indexKey(note)) {
              documents.push({ id: note.id, title: note.title, body: record.body.plainText, tags: (note.tags ?? []).join(' '), collection: note.collection ?? '', updatedAt: note.updatedAt });
              revisions.current.set(note.id, indexKey(note));
            }
          }
          if (documents.length) instance.postMessage({ type: 'upsert-batch', documents } satisfies SearchMessage);
          loaded += batch.length;
          if (offset % (batchSize * 8) === 0 || loaded === list.length) {
            setProgress({ loaded, total: list.length, working: true }); sendQuery();
            await new Promise<void>(resolve => setTimeout(resolve, 0));
          }
        }
        if (!cancelled) { setProgress({ loaded, total: list.length, working: true }); readingComplete.current = true; sendQuery(); }
      } catch { if (!cancelled) { setError('Notizen konnten für die Suche nicht gelesen werden. Sie bleiben unverändert.'); setProgress(previous => ({ ...previous, working: false })); } }
    })();
    return () => { cancelled = true; };
  }, [list]);
  function changeQuery(value: string) { currentQuery.current = value; setQuery(value); sendQuery(); }
  return <section className="search-page"><div className="section-eyebrow">DEINE NOTIZEN</div><h1>Suche</h1><p className="section-intro">Finde deine Gedanken wieder.</p>
    <label className="search-field"><Search size={20} aria-hidden="true"/><span className="sr-only">Notizen durchsuchen</span><input ref={inputRef} type="search" value={query} onChange={event => changeQuery(event.target.value)} placeholder="Notizen durchsuchen…" /></label>
    <div className="search-meta" role="status">{error ? 'Suche möglicherweise unvollständig' : progress.working ? `Suche wird vorbereitet · ${progress.loaded} von ${progress.total} Notizen` : query.trim() ? `${hits.length} ${hits.length === 1 ? 'Ergebnis' : 'Ergebnisse'}${hits.length === 100 ? ' (erste 100)' : ''}` : 'Titel, Text, Tags und Sammlungen durchsuchen'}</div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {!query.trim() ? <div className="search-empty"><h2>Finde deine Notizen.</h2><p>Die Suche läuft nur auf diesem Gerät. Gib ein Wort ein.</p></div> : hits.length === 0 && !progress.working && !error ? <div className="search-empty"><h2>Keine Notizen gefunden.</h2><p>Versuche ein anderes Wort.</p></div> : <div className="search-results">{hits.map(hit => <button className="search-result" key={hit.id} onClick={() => onOpen(hit.id)}><strong>{hit.title}</strong><span>{hit.snippet || 'Kein weiterer Text'}</span><time>{new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(hit.updatedAt)}</time></button>)}</div>}
  </section>;
}
