import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { notes } from '../../database';
import { isCalendarDate, localDate } from '../../database/notes';

export function DailyPicker({ prepare, onOpenNote }: { prepare: () => Promise<boolean>; onOpenNote: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preparing = useRef(false);
  async function changeOpen(next: boolean) {
    if (busy || preparing.current) return;
    if (next) {
      preparing.current = true;
      try {
        if (await prepare()) { setDate(localDate(new Date())); setError(''); setOpen(true); }
      } finally { preparing.current = false; }
    } else setOpen(false);
  }
  async function submit() {
    if (!isCalendarDate(date) || date < '0001-01-01' || date > '9999-12-31') { setError('Choose a valid date.'); return; }
    setBusy(true); setError('');
    try { const note = await notes.getOrCreateDaily(date); setOpen(false); onOpenNote(note.id); }
    catch { setError('Could not open this daily note. Check browser storage and try again.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Choose date</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content daily-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Daily note</Dialog.Title><Dialog.Description className="dialog-description">Open the note for a date, or create it if it does not exist. Dates use this device’s local calendar.</Dialog.Description>
      <label htmlFor="daily-date">Date</label><input id="daily-date" type="date" min="0001-01-01" max="9999-12-31" value={date} disabled={busy} onChange={event => { setDate(event.target.value); setError(''); }}/>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      <div className="dialog-actions"><Dialog.Close asChild><button type="button" className="button secondary" disabled={busy}>Cancel</button></Dialog.Close><button type="button" className="button" disabled={busy} onClick={() => void submit()}>{busy ? 'Opening…' : 'Open daily note'}</button></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
