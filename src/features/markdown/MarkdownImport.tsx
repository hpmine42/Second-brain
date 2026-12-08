import { displayError } from '../../utils/displayError';
import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { notes } from '../../database';
import type { MarkdownPreview } from './importMarkdown';

const maxFileSize = 2 * 1024 * 1024;
export function MarkdownImport({ prepare, onCreated }: { prepare: () => Promise<boolean>; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<MarkdownPreview | null>(null);
  const [error, setError] = useState('');
  const preparing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  function reset() { setPreview(null); setError(''); if (input.current) input.current.value = ''; }
  async function changeOpen(next: boolean) {
    if (busy || preparing.current) return;
    if (next) {
      preparing.current = true;
      try { if (await prepare()) { reset(); setOpen(true); } }
      finally { preparing.current = false; }
    } else { setOpen(false); reset(); }
  }
  async function read(file: File | undefined) {
    setPreview(null); setError('');
    if (!file) return;
    if (file.size > maxFileSize) { setError('Die Markdown-Datei überschreitet 2 MB.'); return; }
    setBusy(true);
    try {
      const { parseMarkdown } = await import('./importMarkdown');
      setPreview(parseMarkdown(new Uint8Array(await file.arrayBuffer()), file.name));
    } catch (failure) { setError(displayError(failure, 'Die Datei konnte nicht gelesen werden.')); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!preview) return;
    setBusy(true); setError('');
    try {
      const note = await notes.createFromDraft(preview.title, preview.content, preview.plainText);
      setOpen(false); reset(); onCreated(note.id);
    } catch { setError('Die Notiz konnte nicht erstellt werden. Vorschau und Original bleiben unverändert. Prüfe den Speicher und versuche es erneut.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Markdown importieren</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content markdown-import-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Markdown importieren</Dialog.Title><Dialog.Description className="dialog-description">Erstelle eine Notiz aus einer UTF-8-Markdown-Datei bis 2 MB. Bestehende Notizen und die Datei bleiben unverändert.</Dialog.Description>
      <p>Formatierung kann sich ändern. Bilder, HTML und unsichere oder relative Links werden nicht unterstützt. Markdown ist keine vollständige Sicherung.</p>
      <label htmlFor="markdown-file">Datei auswählen</label><input ref={input} id="markdown-file" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" disabled={busy} onChange={event => void read(event.currentTarget.files?.[0])}/>
      {preview && <div className="markdown-import-preview"><strong>Vorschau: {preview.title || 'Unbenannte Notiz'}</strong><p>{preview.plainText.slice(0, 4000) || 'Leere Notiz'}</p>{preview.plainText.length > 4000 && <small>Vorschau gekürzt; der gesamte Text wird importiert.</small>}</div>}
      {error && <p className="dialog-error" role="alert">{error}</p>}
      <div className="dialog-actions"><Dialog.Close asChild><button type="button" className="button secondary" disabled={busy}>Abbrechen</button></Dialog.Close><button type="button" className="button" disabled={busy || !preview} onClick={() => void save()}>{busy ? 'Verarbeitung…' : 'Als neue Notiz importieren'}</button></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
