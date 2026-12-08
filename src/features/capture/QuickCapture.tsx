import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { notes } from '../../database';
import { clearCaptureDraft, readCaptureDraft, writeCaptureDraft } from './sessionDraft';

/** Captures become notes only after an atomic save. Tab storage is a best-effort draft aid. */
export function QuickCapture({ prepare, onCreated }: { prepare: () => Promise<boolean>; onCreated: (id: string) => void }) {
  const [initial] = useState(readCaptureDraft);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initial.kind === 'draft' ? initial.draft.title : '');
  const [text, setText] = useState(initial.kind === 'draft' ? initial.draft.text : '');
  const [invalidDraft, setInvalidDraft] = useState(initial.kind === 'invalid');
  const [readBlocked, setReadBlocked] = useState(initial.kind === 'unavailable');
  const [confirmInvalid, setConfirmInvalid] = useState(false);
  const [storageError, setStorageError] = useState(initial.kind === 'unavailable');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preparing = useRef(false);
  const saving = useRef(false);
  const dirty = title.length > 0 || text.length > 0;
  useEffect(() => {
    if (!dirty || savedNoteId) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, savedNoteId]);
  function update(nextTitle: string, nextText: string) {
    setTitle(nextTitle); setText(nextText); setConfirmDiscard(false);
    try { writeCaptureDraft({ title: nextTitle, text: nextText }); setStorageError(false); }
    catch { setStorageError(true); }
  }
  function reset() { setTitle(''); setText(''); setConfirmDiscard(false); setConfirmInvalid(false); setError(''); setOpen(false); setSavedNoteId(null); }
  function discard() {
    try { clearCaptureDraft(); setStorageError(false); reset(); }
    catch { setStorageError(true); setError('Could not clear the temporary draft. Your current text is still here; try again or copy it.'); }
  }
  function retryRead() {
    const result = readCaptureDraft();
    if (result.kind === 'unavailable') return;
    setReadBlocked(false); setStorageError(false);
    if (result.kind === 'invalid') setInvalidDraft(true);
    if (result.kind === 'draft') { setTitle(result.draft.title); setText(result.draft.text); }
  }
  function discardInvalid() {
    try { clearCaptureDraft(); setInvalidDraft(false); setConfirmInvalid(false); setStorageError(false); setError(''); }
    catch { setStorageError(true); setError('Could not clear the unreadable temporary draft.'); }
  }
  async function changeOpen(next: boolean) {
    if (busy || preparing.current) return;
    if (next) {
      preparing.current = true;
      try { if (await prepare()) setOpen(true); }
      finally { preparing.current = false; }
    } else if (savedNoteId) { /* Saved note must not be created again if cleanup failed. */ }
    else if (dirty) setConfirmDiscard(true);
    else setOpen(false);
  }
  function finishSaved(id: string) { reset(); onCreated(id); }
  function retryCleanup() {
    if (!savedNoteId) return;
    try { clearCaptureDraft(); }
    catch { setStorageError(true); setError('The note is saved, but the temporary draft could not be cleared. Retry or open the saved note; the old draft may reappear.'); return; }
    setStorageError(false); finishSaved(savedNoteId);
  }
  async function save() {
    if (saving.current) return;
    if (!title.trim() && !text.trim()) { setError('Write a title or some text first.'); return; }
    saving.current = true; setBusy(true); setError('');
    const paragraphs = text.split('\n').map(line => line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' });
    let id: string;
    try {
      const note = await notes.createFromDraft(title, { type: 'doc', content: paragraphs }, text, { inbox: true });
      id = note.id;
    } catch {
      setError('Could not save this note. Your text is still here; check browser storage or copy it before leaving.');
      saving.current = false; setBusy(false); return;
    }
    setSavedNoteId(id);
    try { clearCaptureDraft(); }
    catch {
      setStorageError(true); setError('The note is saved, but the temporary draft could not be cleared. Retry or open the saved note; the old draft may reappear.');
      saving.current = false; setBusy(false); return;
    }
    setStorageError(false); saving.current = false; setBusy(false);
    finishSaved(id);
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Quick capture</button></Dialog.Trigger>
    {!open && dirty && <span className="capture-draft-hint">Unsaved capture in this tab</span>}
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content capture-dialog" onEscapeKeyDown={event => { if (busy || savedNoteId) event.preventDefault(); }} onPointerDownOutside={event => { if (busy || dirty || savedNoteId || invalidDraft) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Quick capture</Dialog.Title><Dialog.Description className="dialog-description">Save a thought to your inbox as a new note. A temporary draft may survive a reload in this tab, but can disappear when the tab or browser closes. It is not encrypted or included in backups.</Dialog.Description>
      {readBlocked ? <><p role="alert">Temporary capture storage could not be read. Retry before writing to avoid overwriting an existing draft.</p><button className="button secondary" onClick={retryRead}>Retry reading draft</button><button className="button secondary" onClick={() => setOpen(false)}>Close</button></> : invalidDraft ? <><p role="alert">A temporary capture in this tab is unreadable. It has not been overwritten.</p>{confirmInvalid ? <><p>Discard the unreadable draft? It cannot be recovered here.</p><button className="button destructive" onClick={discardInvalid}>Confirm discard unreadable draft</button><button className="button secondary" onClick={() => setConfirmInvalid(false)}>Keep unreadable draft</button></> : <button className="button secondary" onClick={() => setConfirmInvalid(true)}>Discard unreadable draft…</button>}<button className="button secondary" onClick={() => setOpen(false)}>Close</button></> : <>
      <label htmlFor="capture-title">Title <span>(optional)</span></label><input id="capture-title" maxLength={100000} value={title} disabled={busy || Boolean(savedNoteId)} onChange={event => update(event.target.value, text)}/>
      <label htmlFor="capture-text">Text</label><textarea id="capture-text" maxLength={5000000} value={text} disabled={busy || Boolean(savedNoteId)} onChange={event => update(title, event.target.value)}/>
      {storageError && <p role="status">Temporary draft storage is unavailable. Your current text may be lost on reload or closing this tab; copy it or save the note.</p>}
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {confirmDiscard && <p role="alert">Discard this unsaved capture? Its text will be lost.</p>}
      <div className="dialog-actions">{savedNoteId ? <><button className="button secondary" onClick={retryCleanup}>Retry clearing draft</button><button className="button" onClick={() => finishSaved(savedNoteId)}>Open saved note</button></> : confirmDiscard ? <><button className="button secondary" disabled={busy} onClick={() => setConfirmDiscard(false)}>Keep writing</button><button className="button destructive" disabled={busy} onClick={discard}>Discard capture</button>{storageError && <button className="button secondary" onClick={reset}>Leave without clearing temporary storage (an older draft may reappear)</button>}</> : <><button className="button secondary" disabled={busy} onClick={() => void changeOpen(false)}>Cancel</button><button className="button" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save note'}</button></>}</div>
      </>}
      {invalidDraft && error && <p role="alert" className="dialog-error">{error}</p>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
