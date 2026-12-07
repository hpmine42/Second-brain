import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { notes } from '../../database';

/** Captures are normal notes marked for inbox processing. Never discard text on accidental dismissal. */
export function QuickCapture({ prepare, onCreated }: { prepare: () => Promise<boolean>; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preparing = useRef(false);
  const dirty = title.length > 0 || text.length > 0;
  useEffect(() => {
    if (!open || !dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [open, dirty]);
  function reset() { setTitle(''); setText(''); setConfirmDiscard(false); setError(''); setOpen(false); }
  async function changeOpen(next: boolean) {
    if (busy || preparing.current) return;
    if (next) {
      preparing.current = true;
      try { if (await prepare()) setOpen(true); }
      finally { preparing.current = false; }
    } else if (dirty) setConfirmDiscard(true);
    else reset();
  }
  async function save() {
    if (!title.trim() && !text.trim()) { setError('Write a title or some text first.'); return; }
    setBusy(true); setError('');
    const paragraphs = text.split('\n').map(line => line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' });
    try {
      const note = await notes.createFromDraft(title, { type: 'doc', content: paragraphs }, text, { inbox: true });
      reset(); onCreated(note.id);
    } catch { setError('Could not save this note. Your text is still here; check browser storage or copy it before leaving.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Quick capture</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content capture-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy || dirty) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Quick capture</Dialog.Title><Dialog.Description className="dialog-description">Save a thought to your inbox as a new note. It stays on this device until you process it.</Dialog.Description>
      <label htmlFor="capture-title">Title <span>(optional)</span></label><input id="capture-title" maxLength={100000} value={title} disabled={busy} onChange={event => { setTitle(event.target.value); setConfirmDiscard(false); }}/>
      <label htmlFor="capture-text">Text</label><textarea id="capture-text" maxLength={5000000} value={text} disabled={busy} onChange={event => { setText(event.target.value); setConfirmDiscard(false); }}/>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {confirmDiscard && <p role="alert">Discard this unsaved capture? Its text will be lost.</p>}
      <div className="dialog-actions">{confirmDiscard ? <><button className="button secondary" disabled={busy} onClick={() => setConfirmDiscard(false)}>Keep writing</button><button className="button destructive" disabled={busy} onClick={reset}>Discard capture</button></> : <><button className="button secondary" disabled={busy} onClick={() => void changeOpen(false)}>Cancel</button><button className="button" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save note'}</button></>}</div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
