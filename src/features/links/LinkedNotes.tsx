import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import type { Note } from '../../database/schema';
import { relatedNotes } from './relatedNotes';

function label(note: Note) { return note.title.trim() || note.excerpt.trim().split('\n')[0] || 'Unbenannte Notiz'; }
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
      catch { setError('Die Verbindung konnte nicht hinzugefügt werden. Sie besteht vielleicht schon oder das Ziel ist nicht mehr verfügbar.'); }
    }, true); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    setBusy(true); setError('');
    try { await runGuarded(async () => {
      try { await notes.removeLink(noteId, id); }
      catch { setError('Die Verbindung konnte nicht entfernt werden. Prüfe den Speicher und versuche es erneut.'); }
    }, true); } finally { setBusy(false); }
  }
  return <section className="linked-notes" aria-label="Verknüpfte Notizen"><h2>Verknüpfte Notizen</h2><p>Verbindungen werden getrennt vom Notiztext gespeichert.</p>
    {all === undefined ? <p>Verbindungen werden geladen…</p> : <>
      <label htmlFor="note-link-target">Notiz verknüpfen</label><div className="linked-notes-add"><select id="note-link-target" value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}><option value="">Notiz auswählen</option>{available.map(note => <option value={note.id} key={note.id}>{label(note)}</option>)}</select><button type="button" className="button secondary" disabled={busy || !selected} onClick={() => void add()}>Verbindung hinzufügen</button></div>
      <h3>Verbindungen dieser Notiz</h3>{outgoing.length === 0 ? <p>Noch keine Verbindungen.</p> : <ul>{outgoing.map(id => { const target = all.find(note => note.id === id); return <li key={id}>{target ? <button type="button" className="text-button" onClick={() => onOpen(id)}>{label(target)}</button> : <span>Nicht verfügbare Notiz</span>}<button type="button" className="text-button" disabled={busy} aria-label={`Verbindung zu ${target ? label(target) : 'nicht verfügbarer Notiz ' + id} entfernen`} onClick={() => void remove(id)}>Entfernen</button></li>; })}</ul>}
      <h3>Verknüpft von</h3>{backlinks.length === 0 ? <p>Noch keine Rückverweise.</p> : <ul>{backlinks.map(note => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button></li>)}</ul>}
      <h3>Ähnliche Notizen</h3><p>Vorschläge anhand gemeinsamer Tags oder Sammlungen. Sie sind nicht automatisch verknüpft.</p>{related.length === 0 ? <p>Noch keine ähnlichen Notizen.</p> : <ul>{related.map(({ note, sharedTags, sharedCollection }) => <li key={note.id}><button type="button" className="text-button" onClick={() => onOpen(note.id)}>{label(note)}</button><span>{[sharedTags.length ? `Tags: ${sharedTags.join(', ')}` : '', sharedCollection ? `Sammlung: ${sharedCollection}` : ''].filter(Boolean).join(' · ')}</span></li>)}</ul>}
    </>}{error && <p role="alert" className="dialog-error">{error}</p>}
  </section>;
}
