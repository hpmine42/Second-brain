import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import { tagKey } from '../../database/tags';
interface Props { noteId: string; collection: string | undefined; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export function CollectionEditor({ noteId, collection, runGuarded }: Props) {
  const list = useLiveQuery(() => notes.list(), []);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const options = new Map<string, string>();
  for (const note of list ?? []) if (note.collection && !options.has(tagKey(note.collection))) options.set(tagKey(note.collection), note.collection);
  async function assign(value: string | null) {
    setBusy(true); setError('');
    try { await runGuarded(async () => {
      try { await notes.setCollection(noteId, value); setName(''); setChosen(''); }
      catch { setError('Die Sammlung konnte nicht geändert werden. Nutze 1–40 Zeichen und prüfe den Speicher.'); }
    }, true); } finally { setBusy(false); }
  }
  return <section className="collection-editor" aria-label="Sammlung der Notiz"><h2>Sammlung</h2><p>{collection ? <>In <strong>{collection}</strong>.</> : 'Diese Notiz gehört zu keiner Sammlung.'} Sammlungen ordnen Notizen. Leere Sammlungen werden nicht gespeichert.</p>
    {options.size > 0 && <div className="collection-row"><label htmlFor="existing-collection">Vorhandene Sammlung</label><select id="existing-collection" value={chosen} disabled={busy} onChange={event => setChosen(event.target.value)}><option value="">Sammlung auswählen</option>{[...options].sort((a,b) => a[1].localeCompare(b[1])).map(([key, value]) => <option key={key} value={value}>{value}</option>)}</select><button type="button" className="button secondary" disabled={busy || !chosen} onClick={() => void assign(chosen)}>In Sammlung verschieben</button></div>}
    <form onSubmit={event => { event.preventDefault(); void assign(name); }}><label htmlFor="new-collection">Neuer Sammlungsname</label><input id="new-collection" value={name} maxLength={40} disabled={busy} onChange={event => { setName(event.target.value); setError(''); }}/><button type="submit" className="button secondary" disabled={busy || !name.trim()}>Sammlung festlegen</button></form>
    {collection && <button type="button" className="text-button" disabled={busy} onClick={() => void assign(null)}>Aus Sammlung entfernen</button>}{error && <p role="alert" className="dialog-error">{error}</p>}
  </section>;
}
