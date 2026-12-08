import { displayError } from '../../utils/displayError';
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { database } from '../../database';
import { AttachmentRepository, MAX_ATTACHMENT_BYTES } from '../../database/attachments';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const attachments = new AttachmentRepository(database);
interface Props { noteId: string; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export function Attachments({ noteId, runGuarded }: Props) {
  const list = useLiveQuery(() => attachments.list(noteId), [noteId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const input = useRef<HTMLInputElement>(null);
  async function add(file: File | undefined) {
    if (!file) return;
    setError(''); setStatus('');
    if (file.size > MAX_ATTACHMENT_BYTES) { setError('Eine Datei darf höchstens 5 MB groß sein.'); if (input.current) input.current.value = ''; return; }
    setBusy(true);
    try {
      await runGuarded(async () => {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await attachments.add(noteId, file.name, file.type, bytes);
          setStatus('Anhang lokal gespeichert. Denke an eine geprüfte Sicherung.');
        } catch (failure) { setError(failure instanceof Error && (failure.message.startsWith('A note') || failure.message.startsWith('Use a filename') || failure.message.startsWith('Each attachment')) ? displayError(failure, 'Der Anhang konnte nicht gespeichert werden.') : 'Der Anhang konnte nicht gespeichert werden. Deine Originaldatei ist unverändert; prüfe den Browserspeicher.'); }
      }, true);
    } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function download(id: string) {
    setBusy(true); setError(''); setStatus('');
    try {
      const { file, bytes } = await attachments.get(noteId, id);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: 'application/octet-stream' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setStatus('Download gestartet. Prüfe die Datei und öffne nur vertrauenswürdige Dateien.');
    } catch { setError('Der Anhang konnte nicht gelesen werden. Er fehlt möglicherweise oder ist beschädigt.'); }
    finally { setBusy(false); }
  }
  return <section className="attachments" aria-label="Anhänge"><h2>Anhänge</h2><p>Dateien bleiben auf diesem Gerät (maximal 5 MB pro Datei, 20 pro Notiz). Sie fehlen im Verlauf und in Markdown. JSON-Sicherungen enthalten Dateien, sind aber auf 25 MB begrenzt. Prüfe die Sicherung.</p>
    <label htmlFor="attachment-file">Datei hinzufügen</label><input id="attachment-file" ref={input} type="file" disabled={busy} onChange={event => void add(event.currentTarget.files?.[0])}/>
    {error && <p role="alert" className="dialog-error">{error}</p>}{status && <p role="status">{status}</p>}
    {list === undefined ? <p>Anhänge werden geladen…</p> : list.length === 0 ? <p>Noch keine Anhänge.</p> : <ul>{list.map(file => <li key={file.id}><span>{file.name} · {new Intl.NumberFormat().format(file.size)} Bytes</span><div><button type="button" className="text-button" disabled={busy} onClick={() => void download(file.id)}>Herunterladen</button><ConfirmDialog trigger={<button type="button" className="text-button" disabled={busy} aria-label={`Anhang ${file.name} entfernen`}>Entfernen</button>} title="Diesen Anhang entfernen?" description="Der lokale Anhang wird endgültig entfernt und fehlt in zukünftigen Sicherungen. Bereits heruntergeladene Sicherungen bleiben unverändert." confirmLabel="Anhang entfernen" onConfirm={async () => { if (!await runGuarded(() => attachments.remove(noteId, file.id), true)) throw new Error('Removal failed'); }}/></div></li>)}</ul>}
  </section>;
}
