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
    if (file.size > maxFileSize) { setError('Markdown file is larger than the 2 MB limit.'); return; }
    setBusy(true);
    try {
      const { parseMarkdown } = await import('./importMarkdown');
      setPreview(parseMarkdown(new Uint8Array(await file.arrayBuffer()), file.name));
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not read this file.'); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!preview) return;
    setBusy(true); setError('');
    try {
      const note = await notes.createFromDraft(preview.title, preview.content, preview.plainText);
      setOpen(false); reset(); onCreated(note.id);
    } catch { setError('Could not create the note. Your preview and original file remain unchanged; check browser storage and retry.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={next => void changeOpen(next)}>
    <Dialog.Trigger asChild><button type="button" className="filter-toggle">Import Markdown</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content markdown-import-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <Dialog.Title className="dialog-title">Import Markdown</Dialog.Title><Dialog.Description className="dialog-description">Create a new note from a UTF-8 Markdown file up to 2 MB. Existing notes and your original file are never overwritten.</Dialog.Description>
      <p>Formatting may change. Images, HTML, relative or unsafe links and most frontmatter are not supported. Keep the original file; Markdown is not a complete backup.</p>
      <label htmlFor="markdown-file">Choose a file</label><input ref={input} id="markdown-file" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" disabled={busy} onChange={event => void read(event.currentTarget.files?.[0])}/>
      {preview && <div className="markdown-import-preview"><strong>Preview: {preview.title || 'Untitled note'}</strong><p>{preview.plainText.slice(0, 4000) || 'Empty note'}</p>{preview.plainText.length > 4000 && <small>Preview truncated; the full converted text will be imported.</small>}</div>}
      {error && <p className="dialog-error" role="alert">{error}</p>}
      <div className="dialog-actions"><Dialog.Close asChild><button type="button" className="button secondary" disabled={busy}>Cancel</button></Dialog.Close><button type="button" className="button" disabled={busy || !preview} onClick={() => void save()}>{busy ? 'Working…' : 'Import as new note'}</button></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
