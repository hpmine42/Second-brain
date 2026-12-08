import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { notes } from '../../database';
import { normalizeTag } from '../../database/tags';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function TagManager() {
  const tags = useLiveQuery(() => notes.tagCounts(), []);
  const [selected, setSelected] = useState('');
  const [replacement, setReplacement] = useState('');
  const [status, setStatus] = useState('');
  const [snapshot, setSnapshot] = useState<{ label: string; noteIds: string[]; replacement: string } | null>(null);
  const current = tags?.find(tag => tag.key === selected);
  let valid = false;
  try { valid = Boolean(current && normalizeTag(replacement)); } catch { /* The form explains the name requirements. */ }
  return <section className="settings-group tag-manager" aria-label="Tags verwalten"><h2>Tags verwalten</h2><p>Benenne einen Tag in allen Notizen um. Doppelte Tags werden zusammengeführt. Änderungen fehlen im Notizverlauf.</p>
    {tags === undefined ? <p>Tags werden geladen…</p> : tags.length === 0 ? <p>Noch keine Tags.</p> : <>
      <label htmlFor="tag-rename-from">Tag zum Umbenennen</label><select id="tag-rename-from" value={selected} onChange={event => { setSelected(event.target.value); setStatus(''); }}><option value="">Tag auswählen</option>{tags.map(tag => <option key={tag.key} value={tag.key}>{tag.label} ({tag.noteIds.length} {tag.noteIds.length === 1 ? 'Notiz' : 'Notizen'})</option>)}</select>
      <label htmlFor="tag-rename-to">Neuer Tag-Name</label><input id="tag-rename-to" maxLength={40} value={replacement} onChange={event => { setReplacement(event.target.value); setStatus(''); }}/><p>1–40 Zeichen ohne Steuerzeichen.</p>
      <ConfirmDialog trigger={<button type="button" className="button secondary" disabled={!valid} onClick={() => { if (current) setSnapshot({ label: current.label, noteIds: [...current.noteIds], replacement }); }}>Tag umbenennen…</button>} title="Tag umbenennen?" description={`„${snapshot?.label ?? ''}“ in ${snapshot?.noteIds.length ?? 0} ${snapshot?.noteIds.length === 1 ? 'Notiz' : 'Notizen'} zu „${snapshot?.replacement ?? ''}“ ändern? Gleiche Namen werden zusammengeführt. Die Änderung ist nicht im Verlauf. Sichere vorher deine Daten. Wenn sich die Auswahl geändert hat, öffne die Bestätigung erneut.`} confirmLabel="Tag umbenennen" onConfirm={async () => {
        if (!snapshot) throw new Error('Tag unavailable');
        const count = await notes.renameTag(snapshot.label, snapshot.replacement, snapshot.noteIds);
        setStatus(`Tag in ${count} ${count === 1 ? 'Notiz' : 'Notizen'} umbenannt.`); setSelected(''); setReplacement('');
      }}/>
    </>}{status && <p role="status">{status}</p>}
  </section>;
}
