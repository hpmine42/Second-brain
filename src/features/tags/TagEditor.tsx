import { displayError } from '../../utils/displayError';
import { useState } from 'react';
import { notes } from '../../database';
import { MAX_TAG_LENGTH } from '../../database/tags';

interface Props { noteId: string; tags: string[]; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export function TagEditor({ noteId, tags, runGuarded }: Props) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function add() {
    setBusy(true); setError('');
    try {
      await runGuarded(async () => {
        try { await notes.addTag(noteId, value); setValue(''); }
        catch (failure) { setError(failure instanceof Error && (failure.message.startsWith('A tag') || failure.message.startsWith('A note') || failure.message.startsWith('This note already')) ? displayError(failure, 'Der Tag konnte nicht hinzugefügt werden.') : 'Der Tag konnte nicht hinzugefügt werden. Prüfe den Speicher und ob die Notiz noch aktiv ist.'); }
      }, true);
    } finally { setBusy(false); }
  }
  async function remove(tag: string) {
    setBusy(true); setError('');
    try {
      await runGuarded(async () => {
        try { await notes.removeTag(noteId, tag); }
        catch { setError('Der Tag konnte nicht entfernt werden. Prüfe den Speicher und ob die Notiz noch aktiv ist.'); }
      }, true);
    } finally { setBusy(false); }
  }
  return <section className="tag-editor" aria-label="Tags der Notiz">
    <div className="tag-editor-heading">Tags <span>Schlagwörter zum Ordnen</span></div>
    {tags.length > 0 && <ul className="tag-list">{tags.map(tag => <li key={tag}><span>{tag}</span><button type="button" disabled={busy} aria-label={`Tag ${tag} entfernen`} onClick={() => void remove(tag)}>×</button></li>)}</ul>}
    <form onSubmit={event => { event.preventDefault(); void add(); }}><label className="sr-only" htmlFor="tag-name">Tag-Name</label><input id="tag-name" value={value} maxLength={MAX_TAG_LENGTH} disabled={busy} placeholder="Tag hinzufügen" onChange={event => { setValue(event.target.value); setError(''); }}/><button type="submit" className="button secondary" disabled={busy || !value.trim()}>Tag hinzufügen</button></form>
    {error && <p className="dialog-error" role="alert">{error}</p>}
  </section>;
}
