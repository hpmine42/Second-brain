import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import type { Note } from '../../database/schema';

const LIMIT = 60;
function label(note: Note) { return note.title.trim() || note.excerpt.trim().split('\n')[0] || 'Untitled note'; }
export function GraphPage({ onOpen }: { onOpen: (id: string) => void }) {
  const all = useLiveQuery(() => notes.list(), []);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  if (!all) return <section className="graph-page"><h1>Note graph</h1><p>Loading notes…</p></section>;
  const term = query.trim().toLowerCase();
  const matches = term ? all.filter(note => `${note.title}\n${note.excerpt}`.toLowerCase().includes(term)) : all;
  const pages = Math.max(1, Math.ceil(matches.length / LIMIT));
  // A live update can shrink the result set while a later page is open.
  const current = Math.min(page, pages - 1);
  const visible = matches.slice(current * LIMIT, (current + 1) * LIMIT);
  const index = new Map(visible.map((note, i) => [note.id, i]));
  const byId = new Map(all.map(note => [note.id, note]));
  const point = (i: number) => {
    const angle = (i / Math.max(visible.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return { x: 500 + 400 * Math.cos(angle), y: 500 + 400 * Math.sin(angle) };
  };
  const edges = visible.flatMap((note, i) => (note.links ?? []).flatMap(id => {
    const target = index.get(id);
    return target === undefined ? [] : [{ source: i, target, id: `${note.id}-${id}` }];
  }));
  return <section className="graph-page"><div className="section-eyebrow">YOUR LIBRARY</div><h1>Note graph</h1><p>Connections between active notes. The diagram draws links between notes on this page; the list also shows links to active notes outside the page and unavailable targets.</p>
    <label htmlFor="graph-filter">Filter by title or excerpt</label><input id="graph-filter" type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="Filter graph…"/>
    <p role="status">{matches.length ? `Showing ${current * LIMIT + 1}–${current * LIMIT + visible.length} of ${matches.length} matching notes` : 'No matching active notes'}{matches.length > LIMIT ? ' · 60 notes per page' : ''}.</p>
    {pages > 1 && <nav className="graph-pagination" aria-label="Graph pages"><button type="button" className="button secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous page</button><span>Page {current + 1} of {pages}</span><button type="button" className="button secondary" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next page</button></nav>}
    {visible.length > 0 && <>
      <svg className="graph-diagram" viewBox="0 0 1000 1000" aria-hidden="true">
        {edges.map(edge => { const a = point(edge.source), b = point(edge.target); return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>; })}
        {visible.map((note, i) => { const p = point(i); return <g key={note.id}><circle cx={p.x} cy={p.y} r="13"/><text x={p.x} y={p.y - 20} textAnchor="middle">{label(note).slice(0, 18)}</text></g>; })}
      </svg>
      <h2>Notes and outgoing links</h2><p>The list provides direction and full titles. Open a source or active target with its button.</p>
      <ul className="graph-list">{visible.map(note => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button>{!note.links?.length ? <span>No outgoing links</span> : <div className="graph-targets"><span>Links to:</span>{note.links.map(id => { const target = byId.get(id); return target ? <span key={id}><button type="button" className="text-button" onClick={() => onOpen(id)}>{label(target)}</button>{!index.has(id) && ' (outside page)'}</span> : <span key={id}>Unavailable note</span>; })}</div>}</li>)}</ul>
    </>}
  </section>;
}
