import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import type { Note } from '../../database/schema';

const LIMIT = 60;
function label(note: Note) { return note.title.trim() || note.excerpt.trim().split('\n')[0] || 'Untitled note'; }
export function GraphPage({ onOpen }: { onOpen: (id: string) => void }) {
  const all = useLiveQuery(() => notes.list(), []);
  if (!all) return <section className="graph-page"><h1>Note graph</h1><p>Loading notes…</p></section>;
  const visible = all.slice(0, LIMIT);
  const index = new Map(visible.map((note, i) => [note.id, i]));
  const point = (i: number) => {
    const angle = (i / Math.max(visible.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return { x: 500 + 400 * Math.cos(angle), y: 500 + 400 * Math.sin(angle) };
  };
  const edges = visible.flatMap((note, i) => (note.links ?? []).flatMap(id => {
    const target = index.get(id);
    return target === undefined ? [] : [{ source: i, target, id: `${note.id}-${id}` }];
  }));
  return <section className="graph-page"><div className="section-eyebrow">YOUR LIBRARY</div><h1>Note graph</h1><p>Connections between active notes. Links to notes outside this view or in trash are not shown.</p>
    {all.length > LIMIT && <p role="status">Showing the first {LIMIT} of {all.length} notes in current list order. The graph is limited for performance.</p>}
    {visible.length === 0 ? <p>No active notes yet.</p> : <>
      <svg className="graph-diagram" viewBox="0 0 1000 1000" aria-hidden="true">
        {edges.map(edge => { const a = point(edge.source), b = point(edge.target); return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>; })}
        {visible.map((note, i) => { const p = point(i); return <g key={note.id}><circle cx={p.x} cy={p.y} r="13"/><text x={p.x} y={p.y - 20} textAnchor="middle">{label(note).slice(0, 18)}</text></g>; })}
      </svg>
      <h2>Notes and outgoing links</h2><p>The list provides the direction and full titles; open a note with its button.</p>
      <ul className="graph-list">{visible.map(note => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button><span>{(note.links ?? []).filter(id => index.has(id)).map(id => label(visible[index.get(id)!]!)).join(', ') || 'No visible outgoing links'}</span></li>)}</ul>
    </>}
  </section>;
}
