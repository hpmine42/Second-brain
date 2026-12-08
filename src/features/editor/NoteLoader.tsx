import { forwardRef, useEffect, useState } from 'react';
import { notes } from '../../database';
import type { Note, NoteBody } from '../../database/schema';
import { NoteEditor, type EditorHandle } from './NoteEditor';
interface Props { id: string; spellcheck: boolean; onClose: () => void; onTrashed: () => void; onCopy: (id: string) => void; onOpenLink: (id: string) => void; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export const NoteLoader = forwardRef<EditorHandle, Props>(function NoteLoader({ id, spellcheck, onClose, onTrashed, onCopy, onOpenLink, runGuarded }, ref) {
  const [record, setRecord] = useState<{ note: Note; body: NoteBody } | null | undefined>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void notes.get(id).then(result => { if (alive) setRecord(result ?? null); }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [id]);
  if (error) return <div className="detail-empty" role="alert">Diese Notiz konnte nicht geöffnet werden.</div>;
  if (record === undefined) return <div className="detail-empty">Notiz wird geöffnet…</div>;
  if (!record || record.note.deletedAt !== null) return <div className="detail-empty"><h2>Notiz nicht gefunden</h2><p>Sie wurde möglicherweise in einem anderen Fenster gelöscht.</p><button className="button secondary" onClick={onClose}>Zurück zu Notizen</button></div>;
  return <NoteEditor ref={ref} record={record} spellcheck={spellcheck} onClose={onClose} onTrashed={onTrashed} onCopy={onCopy} onOpenLink={onOpenLink} runGuarded={runGuarded}/>;
});
