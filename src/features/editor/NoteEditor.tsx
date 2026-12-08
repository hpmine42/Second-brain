import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { TableKit } from '@tiptap/extension-table';
import { Bold, Italic, List, ListOrdered, Heading2, Quote, Undo2, Redo2, Trash2, ArrowLeft, ListChecks, Table2, Code2, Star, Pin, Inbox } from 'lucide-react';
import { database, notes } from '../../database';
import { readTheme } from '../appearance/theme';
import { RevisionConflict } from '../../database/notes';
import type { Note, NoteBody } from '../../database/schema';
import { AutosaveController, type SaveState } from './AutosaveController';
import { isSafeUrl } from '../../utils/urls';
import { CollectionEditor } from '../collections/CollectionEditor';
import { Attachments } from '../attachments/Attachments';
import { LinkedNotes } from '../links/LinkedNotes';
import { TagEditor } from '../tags/TagEditor';
import { VersionHistory } from '../history/VersionHistory';

export interface EditorHandle { flush: () => Promise<boolean>; }
interface Props { record: { note: Note; body: NoteBody }; spellcheck: boolean; onClose: () => void; onTrashed: () => void; onCopy: (id: string) => void; onOpenLink: (id: string) => void; runGuarded: (action: () => Promise<void> | void, skipFlush?: boolean) => Promise<boolean>; }
export const NoteEditor = forwardRef<EditorHandle, Props>(function NoteEditor({ record, spellcheck, onClose, onTrashed, onCopy, onOpenLink, runGuarded }, ref) {
  const [title, setTitle] = useState(record.note.title);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [failure, setFailure] = useState<unknown>(null);
  const [actionError, setActionError] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [favorite, setFavorite] = useState(Boolean(record.note.favorite));
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [collection, setCollection] = useState(record.note.collection);
  const [inbox, setInbox] = useState(Boolean(record.note.inbox));
  const [inboxBusy, setInboxBusy] = useState(false);
  const [tags, setTags] = useState(record.note.tags ?? []);
  const [pinned, setPinned] = useState(Boolean(record.note.pinned));
  const [pinBusy, setPinBusy] = useState(false);
  const [, setToolbarVersion] = useState(0);
  const titleRef = useRef(record.note.title);
  const [controller] = useState(() => new AutosaveController(
    { title: record.note.title, content: record.body.content, plainText: record.body.plainText }, record.note.rev,
    async (rev, draft) => (await notes.save(record.note.id, rev, draft.title, draft.content, draft.plainText)).rev,
    (state, error) => { setSaveState(state); setFailure(error ?? null); },
  ));
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { isAllowedUri: isSafeUrl, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } } }), TaskList, TaskItem.configure({ nested: true }), TableKit.configure({ table: { renderWrapper: true } })],
    content: record.body.content as JSONContent,
    editorProps: { attributes: { 'aria-label': 'Note body', role: 'textbox', 'aria-multiline': 'true', class: 'note-prose', spellcheck: String(spellcheck) } },
    onTransaction: () => setToolbarVersion(version => version + 1),
    onUpdate: ({ editor: current }) => controller.change({ title: titleRef.current, content: current.getJSON(), plainText: current.getText({ blockSeparator: '\n' }) }),
  });
  useImperativeHandle(ref, () => ({ flush: () => controller.flush() }), [controller]);
  useEffect(() => {
    editor?.setOptions({ editorProps: { attributes: { 'aria-label': 'Note body', role: 'textbox', 'aria-multiline': 'true', class: 'note-prose', spellcheck: String(spellcheck) } } });
  }, [editor, spellcheck]);
  useEffect(() => {
    const subscription = liveQuery(() => notes.get(record.note.id)).subscribe({ next: fresh => {
      if (!fresh || fresh.note.deletedAt !== null) return;
      setFavorite(Boolean(fresh.note.favorite));
      setPinned(Boolean(fresh.note.pinned));
      setInbox(Boolean(fresh.note.inbox));
      setCollection(fresh.note.collection);
      setTags(fresh.note.tags ?? []);
      if (!editor || fresh.note.rev <= controller.currentRevision) return;
      const draft = { title: fresh.note.title, content: fresh.body.content, plainText: fresh.body.plainText };
      if (controller.acceptRemote(fresh.note.rev, draft)) {
        titleRef.current = fresh.note.title; setTitle(fresh.note.title);
        editor?.commands.setContent(fresh.body.content as JSONContent, { emitUpdate: false });
      }
    }, error: () => { setActionError('Could not refresh this note from local storage.'); } });
    return () => subscription.unsubscribe();
  }, [record.note.id, controller, editor]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (controller.dirty) { event.preventDefault(); event.returnValue = ''; } };
    const hidden = () => { if (document.visibilityState === 'hidden') void controller.flush(); };
    const pagehide = () => { void controller.flush(); };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pagehide);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', pagehide); controller.dispose(); };
  }, [controller]);
  async function downloadMarkdown() {
    const draft = controller.currentDraft;
    setExporting(true); setExportStatus(''); setActionError('');
    try {
      const { exportMarkdown } = await import('../markdown/exportMarkdown');
      const contents = exportMarkdown(draft.title, draft.content);
      const url = URL.createObjectURL(new Blob([contents], { type: 'text/markdown;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `note-${record.note.id}.md`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setExportStatus('Markdown download started. Verify the file was saved.');
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Could not export this note as Markdown.'); }
    finally { setExporting(false); }
  }
  async function downloadNoteBackup() {
    setBackingUp(true); setActionError(''); setExportStatus('');
    try {
      await runGuarded(async () => {
        try {
          const { BackupRepository } = await import('../../database/backup');
          const backup = await new BackupRepository(database).exportNote(record.note.id, readTheme());
          const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = `second-brain-note-${record.note.id}.json`;
          document.body.appendChild(anchor); anchor.click(); anchor.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
          setExportStatus('Single-note backup download started. Verify the file was saved.');
        } catch (error) { setActionError(error instanceof Error ? error.message : 'Could not prepare this note backup.'); }
      });
    } finally { setBackingUp(false); }
  }
  async function toggleFavorite() {
    setFavoriteBusy(true); setActionError('');
    try {
      await runGuarded(async () => {
        try { await notes.toggleFavorite(record.note.id); }
        catch { setActionError('Could not update this favorite. The note may have been moved to trash in another window.'); }
      }, true);
    } finally { setFavoriteBusy(false); }
  }
  async function togglePin() {
    setPinBusy(true); setActionError('');
    try {
      await runGuarded(async () => {
        try { await notes.togglePinned(record.note.id); }
        catch { setActionError('Could not update this pin. The note may have been moved to trash in another window.'); }
      }, true);
    } finally { setPinBusy(false); }
  }
  async function changeInbox() {
    setInboxBusy(true); setActionError('');
    try {
      await runGuarded(async () => {
        try { await notes.setInbox(record.note.id, !inbox); }
        catch { setActionError('Could not change inbox status. The note may have been moved to trash in another window.'); }
      }, true);
    } finally { setInboxBusy(false); }
  }
  async function trash() {
    setActionError('');
    await runGuarded(async () => {
      try { await notes.trash(record.note.id, controller.currentRevision); onTrashed(); }
      catch { setActionError('Could not move this note to trash. It may have changed in another window.'); }
    });
  }
  async function prepareHistory(): Promise<number | null> {
    setActionError('');
    let revision: number | null = null;
    await runGuarded(() => { revision = controller.currentRevision; });
    return revision;
  }
  async function restoreVersion(versionId: string, expectedRev: number) {
    if (!await controller.flush()) throw new Error('Your draft could not be saved. Close history and resolve the save error before restoring.');
    if (controller.currentRevision !== expectedRev) throw new Error('This note changed in another window. Close history and review the latest note before trying again.');
    let fresh: { note: Note; body: NoteBody };
    try { fresh = await notes.restoreVersion(record.note.id, versionId, expectedRev); }
    catch (error) {
      if (error instanceof RevisionConflict) throw new Error('This note changed in another window. Close history and review the latest note before trying again.', { cause: error });
      throw new Error('Could not restore this version. The current note was not replaced.', { cause: error });
    }
    if (fresh.note.rev > controller.currentRevision) {
      if (controller.acceptRemote(fresh.note.rev, { title: fresh.note.title, content: fresh.body.content, plainText: fresh.body.plainText })) {
        titleRef.current = fresh.note.title; setTitle(fresh.note.title);
        editor?.commands.setContent(fresh.body.content as JSONContent, { emitUpdate: false });
      } else {
        setActionError('The version was restored, but this window has a newer unsaved draft. Keep a copy if a save conflict appears.');
      }
    }
  }
  async function keepCopy() {
    setActionError('');
    await runGuarded(async () => {
      try { const draft = controller.currentDraft; const copy = await notes.createFromDraft(draft.title, draft.content, draft.plainText); onCopy(copy.id); }
      catch { setActionError('Could not save a copy. Your draft is still in this window; copy the text below.'); }
    }, true);
  }
  const buttons = editor ? [
    { label: 'Bold', icon: Bold, action: () => editor.chain().focus().toggleBold().run(), active: editor.isActive('bold') },
    { label: 'Italic', icon: Italic, action: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive('italic') },
    { label: 'Heading', icon: Heading2, action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: editor.isActive('heading', { level: 2 }) },
    { label: 'Bullet list', icon: List, action: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive('bulletList') },
    { label: 'Numbered list', icon: ListOrdered, action: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive('orderedList') },
    { label: 'Quote', icon: Quote, action: () => editor.chain().focus().toggleBlockquote().run(), active: editor.isActive('blockquote') },
    { label: 'Checklist', icon: ListChecks, action: () => editor.chain().focus().toggleTaskList().run(), active: editor.isActive('taskList') },
    { label: 'Code block', icon: Code2, action: () => editor.chain().focus().toggleCodeBlock().run(), active: editor.isActive('codeBlock') },
    { label: 'Insert table', icon: Table2, action: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), active: false },
    { label: 'Undo', icon: Undo2, action: () => editor.chain().focus().undo().run(), active: false },
    { label: 'Redo', icon: Redo2, action: () => editor.chain().focus().redo().run(), active: false },
  ] : [];
  return <section className="editor-panel" aria-label="Note editor">
    <div className="editor-top"><button type="button" className="icon-button mobile-back" aria-label="Back to notes" onClick={onClose}><ArrowLeft size={19}/></button><div className="save-status" role="status" aria-label="Note save status">{saveState === 'saved' ? 'Saved locally' : saveState === 'failed' ? 'Save failed' : 'Saving…'}</div><button type="button" className="icon-button favorite-action" aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={favorite} title={favorite ? 'Remove from favorites' : 'Add to favorites'} disabled={favoriteBusy} onClick={() => void toggleFavorite()}><Star size={18} fill={favorite ? 'currentColor' : 'none'}/></button><button type="button" className="icon-button favorite-action" aria-label={pinned ? 'Unpin note' : 'Pin note'} aria-pressed={pinned} title={pinned ? 'Unpin note' : 'Pin note'} disabled={pinBusy} onClick={() => void togglePin()}><Pin size={18} fill={pinned ? 'currentColor' : 'none'}/></button><button type="button" className="icon-button favorite-action" aria-label={inbox ? 'Mark as processed' : 'Move to inbox'} aria-pressed={inbox} title={inbox ? 'Mark as processed' : 'Move to inbox'} disabled={inboxBusy} onClick={() => void changeInbox()}><Inbox size={18}/></button><VersionHistory noteId={record.note.id} onPrepare={prepareHistory} onRestore={restoreVersion}/><button type="button" className="icon-button danger-action" aria-label="Move note to trash" onClick={() => void trash()}><Trash2 size={18}/></button></div>
    {saveState === 'failed' && <div className="error-banner" role="alert"><strong>{failure instanceof RevisionConflict ? 'This note changed in another window.' : 'Your changes could not be saved.'}</strong><p>Your draft is still in this window. {failure instanceof RevisionConflict ? 'Keep it as a new note to avoid overwriting the other version.' : 'Check browser storage and try again, or copy the text below before leaving.'}</p><div className="error-actions">{!(failure instanceof RevisionConflict) && <button className="button secondary" onClick={() => void controller.retry()}>Retry save</button>}<button className="button secondary" onClick={() => void keepCopy()}>Save draft as a new note</button></div><label>Draft text<textarea readOnly value={`${controller.currentDraft.title}\n\n${controller.currentDraft.plainText}`} /></label></div>}
    {actionError && <div className="error-banner" role="alert">{actionError}</div>}
    <div className="editor-body"><input className="title-input" aria-label="Note title" placeholder="Untitled note" value={title} onChange={event => { const next = event.target.value; titleRef.current = next; setTitle(next); controller.change({ ...controller.currentDraft, title: next }); }} onBlur={() => void controller.flush()} />
      <CollectionEditor noteId={record.note.id} collection={collection} runGuarded={runGuarded}/>
      <TagEditor noteId={record.note.id} tags={tags} runGuarded={runGuarded}/>
      <div className="format-toolbar" role="toolbar" aria-label="Text formatting">{buttons.map(({label, icon: Icon, action, active}) => <button type="button" title={label} aria-label={label} aria-pressed={active} className="tool-button" key={label} onMouseDown={event => event.preventDefault()} onClick={action}><Icon size={17}/></button>)}</div>
      <div className="markdown-export"><button type="button" className="text-button" disabled={exporting} onClick={() => void downloadMarkdown()}>{exporting ? 'Preparing Markdown…' : 'Export Markdown'}</button><span>For sharing; formatting may change. Use JSON backups for recovery.</span>{exportStatus && <span role="status">{exportStatus}</span>}</div>
      <div className="markdown-export"><button type="button" className="text-button" disabled={backingUp} onClick={() => void downloadNoteBackup()}>{backingUp ? 'Preparing note backup…' : 'Back up this note'}</button><span>Includes saved content, history and attachments, up to 25 MB. Other notes are not included; links between separately imported copies may not reconnect. Verify the file; it is not encrypted.</span></div>
      {editor?.isActive('table') && <div className="table-toolbar" role="toolbar" aria-label="Table actions">
        <button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().addRowAfter().run()}>Add row</button><button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().deleteRow().run()}>Delete row</button><button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().addColumnAfter().run()}>Add column</button><button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().deleteColumn().run()}>Delete column</button><button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Toggle header</button><button onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
      </div>}
      <div onBlur={() => void controller.flush()}><EditorContent editor={editor}/></div>
      <Attachments noteId={record.note.id} runGuarded={runGuarded}/>
      <LinkedNotes noteId={record.note.id} onOpen={onOpenLink} runGuarded={runGuarded}/>
    </div>
  </section>;
});
