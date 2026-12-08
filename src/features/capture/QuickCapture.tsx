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
    catch { setStorageError(true); setError('Der Entwurf konnte nicht gelöscht werden. Dein Text ist noch hier; versuche es erneut oder kopiere ihn.'); }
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
    catch { setStorageError(true); setError('Der unlesbare Entwurf konnte nicht gelöscht werden.'); }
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
    catch { setStorageError(true); setError('Die Notiz ist gespeichert, aber der Entwurf konnte nicht gelöscht werden. Versuche es erneut oder öffne die Notiz. Der alte Entwurf kann erneut erscheinen.'); return; }
    setStorageError(false); finishSaved(savedNoteId);
  }
  async function save() {
    if (saving.current) return;
    if (!title.trim() && !text.trim()) { setError('Schreibe zuerst einen Titel oder Text.'); return; }
    saving.current = true; setBusy(true); setError('');
    const paragraphs = text.split('\n').map(line => line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' });
    let id: string;
    try {
      const note = await notes.createFromDraft(title, { type: 'doc', content: paragraphs }, text, { inbox: true });
      id = note.id;
    } catch {
      setError('Die Notiz konnte nicht gespeichert werden. Dein Text ist noch hier; prüfe den Speicher oder kopiere ihn.');
      saving.current = false; setBusy(false); return;
    }
    setSavedNoteId(id);
    try { clearCaptureDraft(); }
    catch {
      setStorageError(true); setError('Die Notiz ist gespeichert, aber der Entwurf konnte nicht gelöscht werden. Versuche es erneut oder öffne die Notiz. Der alte Entwurf kann erneut erscheinen.');
      saving.current = false; setBusy(false); return;
    }
    setStorageError(false); saving.current = false; setBusy(false);
    finishSaved(id);
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Schnellerfassung</button></Dialog.Trigger>
    {!open && dirty && <span className="capture-draft-hint">Ungespeicherter Entwurf in diesem Tab</span>}
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content capture-dialog" onEscapeKeyDown={event => { if (busy || savedNoteId) event.preventDefault(); }} onPointerDownOutside={event => { if (busy || dirty || savedNoteId || invalidDraft) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Schnellerfassung</Dialog.Title><Dialog.Description className="dialog-description">Speichere eine Idee im Eingang. Der temporäre Entwurf kann beim Schließen verloren gehen. Er ist unverschlüsselt und nicht in Sicherungen enthalten.</Dialog.Description>
      {readBlocked ? <><p role="alert">Der Entwurfsspeicher ist nicht lesbar. Versuche es erneut, bevor du schreibst.</p><button className="button secondary" onClick={retryRead}>Entwurf erneut lesen</button><button className="button secondary" onClick={() => setOpen(false)}>Schließen</button></> : invalidDraft ? <><p role="alert">Ein Entwurf in diesem Tab ist nicht lesbar. Er wurde nicht überschrieben.</p>{confirmInvalid ? <><p>Unlesbaren Entwurf verwerfen? Er kann hier nicht wiederhergestellt werden.</p><button className="button destructive" onClick={discardInvalid}>Unlesbaren Entwurf verwerfen</button><button className="button secondary" onClick={() => setConfirmInvalid(false)}>Entwurf behalten</button></> : <button className="button secondary" onClick={() => setConfirmInvalid(true)}>Unlesbaren Entwurf verwerfen…</button>}<button className="button secondary" onClick={() => setOpen(false)}>Schließen</button></> : <>
      <label htmlFor="capture-title">Titel <span>(optional)</span></label><input id="capture-title" maxLength={100000} value={title} disabled={busy || Boolean(savedNoteId)} onChange={event => update(event.target.value, text)}/>
      <label htmlFor="capture-text">Text</label><textarea id="capture-text" maxLength={5000000} value={text} disabled={busy || Boolean(savedNoteId)} onChange={event => update(title, event.target.value)}/>
      {storageError && <p role="status">Der Entwurfsspeicher ist nicht verfügbar. Kopiere den Text oder speichere die Notiz, bevor du den Tab schließt.</p>}
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {confirmDiscard && <p role="alert">Entwurf verwerfen? Der Text geht verloren.</p>}
      <div className="dialog-actions">{savedNoteId ? <><button className="button secondary" onClick={retryCleanup}>Entwurf erneut löschen</button><button className="button" onClick={() => finishSaved(savedNoteId)}>Gespeicherte Notiz öffnen</button></> : confirmDiscard ? <><button className="button secondary" disabled={busy} onClick={() => setConfirmDiscard(false)}>Weiterschreiben</button><button className="button destructive" disabled={busy} onClick={discard}>Entwurf verwerfen</button>{storageError && <button className="button secondary" onClick={reset}>Verlassen, ohne den Entwurf zu löschen (ein älterer Entwurf kann erneut erscheinen)</button>}</> : <><button className="button secondary" disabled={busy} onClick={() => void changeOpen(false)}>Abbrechen</button><button className="button" disabled={busy} onClick={() => void save()}>{busy ? 'Speichern…' : 'Notiz speichern'}</button></>}</div>
      </>}
      {invalidDraft && error && <p role="alert" className="dialog-error">{error}</p>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
