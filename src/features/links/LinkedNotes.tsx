import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import type { Note } from '../../database/schema';
import { relatedNotes } from './relatedNotes';

function label(note: Note) { return note.title.trim() || note.excerpt.trim().split('\n')[0] || 'Untitled note'; }
interface Props { noteId: string; onOpen: (id: string) => void; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export function LinkedNotes({ noteId, onOpen, runGuarded }: Props) {
  const all = useLiveQuery(() => notes.list(), []);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const source = all?.find(note => note.id === noteId);
  const outgoing = source?.links ?? [];
  const available = (all ?? []).filter(note => note.id !== noteId && !outgoing.includes(note.id));
  const backlinks = (all ?? []).filter(note => note.links?.includes(noteId));
  const related = source ? relatedNotes(source, all ?? []) : [];
  async function add() {
    if (!selected) return;
    setBusy(true); setError('');
    try { await runGuarded(async () => {
      try { await notes.addLink(noteId, selected); setSelected(''); }
      catch { setError('Could not add this link. It may already exist or the target may no longer be active.'); }
    }, true); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    setBusy(true); setError('');
    try { await runGuarded(async () => {
      try { await notes.removeLink(noteId, id); }
      catch { setError('Could not remove this link. Check browser storage and try again.'); }
    }, true); } finally { setBusy(false); }
  }
  return <section className="linked-notes" aria-label="Linked notes"><h2>Linked notes</h2><p>Links are stored separately from the note text.</p>
    {all === undefined ? <p>Loading links…</p> : <>
      <label htmlFor="note-link-target">Link to a note</label><div className="linked-notes-add"><select id="note-link-target" value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}><option value="">Choose a note</option>{available.map(note => <option value={note.id} key={note.id}>{label(note)}</option>)}</select><button type="button" className="button secondary" disabled={busy || !selected} onClick={() => void add()}>Add link</button></div>
      <h3>Links from this note</h3>{outgoing.length === 0 ? <p>No links yet.</p> : <ul>{outgoing.map(id => { const target = all.find(note => note.id === id); return <li key={id}>{target ? <button type="button" className="text-button" onClick={() => onOpen(id)}>{label(target)}</button> : <span>Unavailable note</span>}<button type="button" className="text-button" disabled={busy} aria-label={`Remove link to ${target ? label(target) : 'unavailable note ' + id}`} onClick={() => void remove(id)}>Remove</button></li>; })}</ul>}
      <h3>Linked from</h3>{backlinks.length === 0 ? <p>No backlinks yet.</p> : <ul>{backlinks.map(note => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button></li>)}</ul>}
      <h3>Related notes</h3><p>Based on shared tags or collection, excluding already linked notes. Suggestions are not links.</p>{related.length === 0 ? <p>No related notes yet.</p> : <ul>{related.map(({ note, sharedTags, sharedCollection }) => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button><span>{[sharedTags.length ? `Tags: ${sharedTags.join(', ')}` : '', sharedCollection ? `Collection: ${sharedCollection}` : ''].filter(Boolean).join(' · ')}</span></li>)}</ul>}
    </>}{error && <p role="alert" className="dialog-error">{error}</p>}
  </section>;
}
