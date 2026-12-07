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
    if (file.size > MAX_ATTACHMENT_BYTES) { setError('Each attachment must be 5 MB or smaller.'); if (input.current) input.current.value = ''; return; }
    setBusy(true);
    try {
      await runGuarded(async () => {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await attachments.add(noteId, file.name, file.type, bytes);
          setStatus('Attachment saved locally. Include it in a verified backup.');
        } catch (failure) { setError(failure instanceof Error && (failure.message.startsWith('A note') || failure.message.startsWith('Use a filename') || failure.message.startsWith('Each attachment')) ? failure.message : 'Could not save this attachment. Your original file is unchanged; check local storage.'); }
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
      setStatus('Download started. Verify the file was saved; open files only if you trust them.');
    } catch { setError('Could not read this attachment. It may be missing or damaged.'); }
    finally { setBusy(false); }
  }
  return <section className="attachments" aria-label="Attachments"><h2>Attachments</h2><p>Files stay on this device, up to 5 MB each and 20 per note. They are not in history or Markdown. JSON backups include files but are limited to 25 MB total; verify your backup.</p>
    <label htmlFor="attachment-file">Add a file</label><input id="attachment-file" ref={input} type="file" disabled={busy} onChange={event => void add(event.currentTarget.files?.[0])}/>
    {error && <p role="alert" className="dialog-error">{error}</p>}{status && <p role="status">{status}</p>}
    {list === undefined ? <p>Loading attachments…</p> : list.length === 0 ? <p>No attachments yet.</p> : <ul>{list.map(file => <li key={file.id}><span>{file.name} · {new Intl.NumberFormat().format(file.size)} bytes</span><div><button type="button" className="text-button" disabled={busy} onClick={() => void download(file.id)}>Download</button><ConfirmDialog trigger={<button type="button" className="text-button" disabled={busy} aria-label={`Remove attachment ${file.name}`}>Remove</button>} title="Remove this attachment?" description="This permanently removes the local attachment. It will not be in future backups. Previously downloaded backups are unchanged." confirmLabel="Remove attachment" onConfirm={async () => { if (!await runGuarded(() => attachments.remove(noteId, file.id), true)) throw new Error('Removal failed'); }}/></div></li>)}</ul>}
  </section>;
}
