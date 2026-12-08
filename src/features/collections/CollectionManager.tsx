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
  return <section className="settings-group tag-manager" aria-label="Sammlungen verwalten"><h2>Sammlungen verwalten</h2><p>Benenne eine Sammlung in allen Notizen um. Ein vorhandener Name verbindet die Gruppen. Änderungen fehlen im Notizverlauf.</p>
    {collections === undefined ? <p>Sammlungen werden geladen…</p> : collections.length === 0 ? <p>Noch keine Sammlungen.</p> : <>
      <label htmlFor="collection-rename-from">Sammlung zum Umbenennen</label><select id="collection-rename-from" value={selected} onChange={event => { setSelected(event.target.value); setStatus(''); }}><option value="">Sammlung auswählen</option>{collections.map(item => <option key={item.key} value={item.key}>{item.label} ({item.noteIds.length} {item.noteIds.length === 1 ? 'Notiz' : 'Notizen'})</option>)}</select>
      <label htmlFor="collection-rename-to">Neuer Sammlungsname</label><input id="collection-rename-to" maxLength={40} value={replacement} onChange={event => { setReplacement(event.target.value); setStatus(''); }}/><p>1–40 Zeichen ohne Steuerzeichen.</p>
      <ConfirmDialog trigger={<button type="button" className="button secondary" disabled={!valid} onClick={() => { if (current) setSnapshot({ label: current.label, noteIds: [...current.noteIds], replacement }); }}>Sammlung umbenennen…</button>} title="Sammlung umbenennen?" description={`„${snapshot?.label ?? ''}“ in ${snapshot?.noteIds.length ?? 0} ${snapshot?.noteIds.length === 1 ? 'Notiz' : 'Notizen'} zu „${snapshot?.replacement ?? ''}“ ändern? Gleiche Namen werden zusammengeführt. Die Änderung ist nicht im Verlauf. Sichere vorher deine Daten. Wenn sich die Auswahl geändert hat, öffne die Bestätigung erneut.`} confirmLabel="Sammlung umbenennen" onConfirm={async () => {
        if (!snapshot) throw new Error('Sammlung nicht verfügbar');
        const count = await notes.renameCollection(snapshot.label, snapshot.replacement, snapshot.noteIds);
        setStatus(`Sammlung in ${count} ${count === 1 ? 'Notiz' : 'Notizen'} umbenannt.`); setSelected(''); setReplacement('');
      }}/>
    </>}{status && <p role="status">{status}</p>}
  </section>;
}
