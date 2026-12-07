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
      catch { setError('Could not update the collection. Use 1–40 characters and check local storage.'); }
    }, true); } finally { setBusy(false); }
  }
  return <section className="collection-editor" aria-label="Note collection"><h2>Collection</h2><p>{collection ? <>In <strong>{collection}</strong>.</> : 'This note is not in a collection.'} Collections are labels on notes; empty collections are not retained.</p>
    {options.size > 0 && <div className="collection-row"><label htmlFor="existing-collection">Existing collection</label><select id="existing-collection" value={chosen} disabled={busy} onChange={event => setChosen(event.target.value)}><option value="">Choose a collection</option>{[...options].sort((a,b) => a[1].localeCompare(b[1])).map(([key, value]) => <option key={key} value={value}>{value}</option>)}</select><button type="button" className="button secondary" disabled={busy || !chosen} onClick={() => void assign(chosen)}>Move to collection</button></div>}
    <form onSubmit={event => { event.preventDefault(); void assign(name); }}><label htmlFor="new-collection">New collection name</label><input id="new-collection" value={name} maxLength={40} disabled={busy} onChange={event => { setName(event.target.value); setError(''); }}/><button type="submit" className="button secondary" disabled={busy || !name.trim()}>Set collection</button></form>
    {collection && <button type="button" className="text-button" disabled={busy} onClick={() => void assign(null)}>Remove from collection</button>}{error && <p role="alert" className="dialog-error">{error}</p>}
  </section>;
}
