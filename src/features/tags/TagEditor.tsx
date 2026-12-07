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
        catch (failure) { setError(failure instanceof Error && (failure.message.startsWith('A tag') || failure.message.startsWith('A note') || failure.message.startsWith('This note already')) ? failure.message : 'Could not add the tag. Check storage or whether this note is still active.'); }
      }, true);
    } finally { setBusy(false); }
  }
  async function remove(tag: string) {
    setBusy(true); setError('');
    try {
      await runGuarded(async () => {
        try { await notes.removeTag(noteId, tag); }
        catch { setError('Could not remove the tag. Check storage or whether this note is still active.'); }
      }, true);
    } finally { setBusy(false); }
  }
  return <section className="tag-editor" aria-label="Note tags">
    <div className="tag-editor-heading">Tags <span>Local labels for organizing notes</span></div>
    {tags.length > 0 && <ul className="tag-list">{tags.map(tag => <li key={tag}><span>{tag}</span><button type="button" disabled={busy} aria-label={`Remove tag ${tag}`} onClick={() => void remove(tag)}>×</button></li>)}</ul>}
    <form onSubmit={event => { event.preventDefault(); void add(); }}><label className="sr-only" htmlFor="tag-name">Tag name</label><input id="tag-name" value={value} maxLength={MAX_TAG_LENGTH} disabled={busy} placeholder="Add a tag" onChange={event => { setValue(event.target.value); setError(''); }}/><button type="submit" className="button secondary" disabled={busy || !value.trim()}>Add tag</button></form>
    {error && <p className="dialog-error" role="alert">{error}</p>}
  </section>;
}
