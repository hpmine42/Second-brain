import { useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import * as Dialog from '@radix-ui/react-dialog';
import { History } from 'lucide-react';
import { notes } from '../../database';
import type { NoteVersion } from '../../database/schema';

interface Props { noteId: string; onPrepare: () => Promise<number | null>; onRestore: (versionId: string, expectedRev: number) => Promise<void>; }
export function VersionHistory({ noteId, onPrepare, onRestore }: Props) {
  const baseline = useRef<number | null>(null);
  const preparing = useRef(false);
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<NoteVersion[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    const subscription = liveQuery(() => notes.listVersions(noteId)).subscribe({
      next: setVersions, error: () => setError('Der Notizverlauf konnte nicht geladen werden.'),
    });
    return () => subscription.unsubscribe();
  }, [noteId, open]);
  const selected = versions?.find(version => version.id === selectedId);
  async function changeOpen(next: boolean) {
    if (busy || preparing.current) return;
    if (next) {
      preparing.current = true;
      try { baseline.current = await onPrepare(); if (baseline.current !== null) setOpen(true); }
      finally { preparing.current = false; }
      return;
    }
    setOpen(false);
    if (!next) { setVersions(null); setSelectedId(null); setConfirming(false); setError(''); }
  }
  async function restore() {
    if (!selected || baseline.current === null) return;
    setBusy(true); setError('');
    try { await onRestore(selected.id, baseline.current); setOpen(false); setVersions(null); setSelectedId(null); setConfirming(false); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Diese Version konnte nicht wiederhergestellt werden.'); setConfirming(false); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="icon-button" aria-label="Notizverlauf" title="Notizverlauf"><History size={18}/></button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content history-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Notizverlauf</Dialog.Title><Dialog.Description className="dialog-description">Momentaufnahmen entstehen regelmäßig und vor dem Löschen oder Wiederherstellen. Nicht jede Änderung wird erfasst.</Dialog.Description>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {versions === null ? <p>Verlauf wird geladen…</p> : versions.length === 0 ? <p>Noch keine Momentaufnahmen.</p> : <div className="history-layout"><div className="history-list" aria-label="Gespeicherte Momentaufnahmen">{versions.map(version => <button type="button" key={version.id} className={`history-item ${selectedId === version.id ? 'selected' : ''}`} aria-pressed={selectedId === version.id} disabled={busy} onClick={() => { setSelectedId(version.id); setConfirming(false); setError(''); }}><strong>{version.title || 'Unbenannte Notiz'}</strong><span>{new Date(version.createdAt).toLocaleString('de-DE')} · {version.reason === 'edit' ? 'Bearbeitet' : version.reason === 'trash' ? 'Papierkorb' : 'Wiederhergestellt'}</span></button>)}</div>
        <div className="history-preview">{selected ? <><h3>{selected.title || 'Unbenannte Notiz'}</h3><p className="history-plaintext">{selected.plainText.slice(0, 4000) || 'Leere Notiz'}</p>{selected.plainText.length > 4000 && <small>Vorschau gekürzt; die vollständige Version wird wiederhergestellt.</small>}{confirming ? <><p>Aktuelle Notiz durch diese Version ersetzen? Die gespeicherte Notiz wird vorher im Verlauf gesichert.</p><div className="history-actions"><button className="button secondary" disabled={busy} onClick={() => setConfirming(false)}>Wiederherstellung abbrechen</button><button className="button" disabled={busy} onClick={() => void restore()}>{busy ? 'Wiederherstellen…' : 'Wiederherstellung bestätigen'}</button></div></> : <button className="button secondary" onClick={() => setConfirming(true)}>Diese Version wiederherstellen</button>}</> : <p>Wähle eine Version für die Vorschau.</p>}</div></div>}
      <div className="dialog-actions"><Dialog.Close asChild><button className="button secondary" disabled={busy}>Schließen</button></Dialog.Close></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
