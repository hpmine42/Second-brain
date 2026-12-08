import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import { normalizeTag } from '../../database/tags';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function CollectionManager() {
  const collections = useLiveQuery(() => notes.collectionCounts(), []);
  const [selected, setSelected] = useState('');
  const [replacement, setReplacement] = useState('');
  const [status, setStatus] = useState('');
  const [snapshot, setSnapshot] = useState<{ label: string; noteIds: string[]; replacement: string } | null>(null);
  const current = collections?.find(collection => collection.key === selected);
  let valid = false;
  try { valid = Boolean(current && normalizeTag(replacement)); } catch { /* Requirements are described below the input. */ }
  return <section className="settings-group tag-manager" aria-label="Manage collections"><h2>Manage collections</h2><p>Rename a collection across active notes and trash. Choosing an existing name combines the groups. Collection changes are not included in note history.</p>
    {collections === undefined ? <p>Loading collections…</p> : collections.length === 0 ? <p>No collections yet.</p> : <>
      <label htmlFor="collection-rename-from">Collection to rename</label><select id="collection-rename-from" value={selected} onChange={event => { setSelected(event.target.value); setStatus(''); }}><option value="">Choose a collection</option>{collections.map(item => <option key={item.key} value={item.key}>{item.label} ({item.noteIds.length} {item.noteIds.length === 1 ? 'note' : 'notes'})</option>)}</select>
      <label htmlFor="collection-rename-to">New collection name</label><input id="collection-rename-to" maxLength={40} value={replacement} onChange={event => { setReplacement(event.target.value); setStatus(''); }}/><p>Use 1–40 characters without control characters.</p>
      <ConfirmDialog trigger={<button type="button" className="button secondary" disabled={!valid} onClick={() => { if (current) setSnapshot({ label: current.label, noteIds: [...current.noteIds], replacement }); }}>Rename collection…</button>} title="Rename this collection?" description={`Rename “${snapshot?.label ?? ''}” to “${snapshot?.replacement ?? ''}” on ${snapshot?.noteIds.length ?? 0} active or trashed notes. Existing groups with the new name will be combined. This cannot be undone through note history; keep a backup. If membership changed, cancel and reopen to review the current selection.`} confirmLabel="Rename collection" onConfirm={async () => {
        if (!snapshot) throw new Error('Collection unavailable');
        const count = await notes.renameCollection(snapshot.label, snapshot.replacement, snapshot.noteIds);
        setStatus(`Renamed the collection on ${count} ${count === 1 ? 'note' : 'notes'}.`); setSelected(''); setReplacement('');
      }}/>
    </>}{status && <p role="status">{status}</p>}
  </section>;
}
