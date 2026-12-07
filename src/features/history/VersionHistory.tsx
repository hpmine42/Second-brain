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
      next: setVersions, error: () => setError('Could not load note history from local storage.'),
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
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not restore this version.'); setConfirming(false); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="icon-button" aria-label="Note history" title="Note history"><History size={18}/></button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content history-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Note history</Dialog.Title><Dialog.Description className="dialog-description">Snapshots are made periodically, before trashing, and before a version is restored. They are not a complete record of every edit.</Dialog.Description>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      {versions === null ? <p>Loading history…</p> : versions.length === 0 ? <p>No saved snapshots yet.</p> : <div className="history-layout"><div className="history-list" aria-label="Saved snapshots">{versions.map(version => <button type="button" key={version.id} className={`history-item ${selectedId === version.id ? 'selected' : ''}`} aria-pressed={selectedId === version.id} disabled={busy} onClick={() => { setSelectedId(version.id); setConfirming(false); setError(''); }}><strong>{version.title || 'Untitled note'}</strong><span>{new Date(version.createdAt).toLocaleString()} · {version.reason}</span></button>)}</div>
        <div className="history-preview">{selected ? <><h3>{selected.title || 'Untitled note'}</h3><p className="history-plaintext">{selected.plainText.slice(0, 4000) || 'Empty note'}</p>{selected.plainText.length > 4000 && <small>Preview truncated; the full snapshot will be restored.</small>}{confirming ? <><p>Replace the current note with this snapshot? The current saved note will first be added to history.</p><div className="history-actions"><button className="button secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel restore</button><button className="button" disabled={busy} onClick={() => void restore()}>{busy ? 'Restoring…' : 'Confirm restore'}</button></div></> : <button className="button secondary" onClick={() => setConfirming(true)}>Restore this version</button>}</> : <p>Select a snapshot to preview it.</p>}</div></div>}
      <div className="dialog-actions"><Dialog.Close asChild><button className="button secondary" disabled={busy}>Close</button></Dialog.Close></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
