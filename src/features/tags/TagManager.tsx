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
  return <section className="settings-group tag-manager" aria-label="Manage tags"><h2>Manage tags</h2><p>Rename a tag across active notes and trash. If a note already has the new tag, duplicates are combined. Tag changes are not included in note history.</p>
    {tags === undefined ? <p>Loading tags…</p> : tags.length === 0 ? <p>No tags yet.</p> : <>
      <label htmlFor="tag-rename-from">Tag to rename</label><select id="tag-rename-from" value={selected} onChange={event => { setSelected(event.target.value); setStatus(''); }}><option value="">Choose a tag</option>{tags.map(tag => <option key={tag.key} value={tag.key}>{tag.label} ({tag.noteIds.length} {tag.noteIds.length === 1 ? 'note' : 'notes'})</option>)}</select>
      <label htmlFor="tag-rename-to">New tag name</label><input id="tag-rename-to" maxLength={40} value={replacement} onChange={event => { setReplacement(event.target.value); setStatus(''); }}/><p>Use 1–40 characters without control characters.</p>
      <ConfirmDialog trigger={<button type="button" className="button secondary" disabled={!valid} onClick={() => { if (current) setSnapshot({ label: current.label, noteIds: [...current.noteIds], replacement }); }}>Rename tag…</button>} title="Rename this tag?" description={`Rename “${snapshot?.label ?? ''}” to “${snapshot?.replacement ?? ''}” on ${snapshot?.noteIds.length ?? 0} active or trashed notes. If the new tag already exists on a note, duplicates will be combined. This cannot be undone through note history; keep a backup. If membership changed, cancel and reopen to review the current selection.`} confirmLabel="Rename tag" onConfirm={async () => {
        if (!snapshot) throw new Error('Tag unavailable');
        const count = await notes.renameTag(snapshot.label, snapshot.replacement, snapshot.noteIds);
        setStatus(`Renamed the tag on ${count} ${count === 1 ? 'note' : 'notes'}.`); setSelected(''); setReplacement('');
      }}/>
    </>}{status && <p role="status">{status}</p>}
  </section>;
}
