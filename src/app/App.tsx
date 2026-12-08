import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PwaStatus } from '../features/pwa/PwaStatus';
import { isIOS, useInstallPrompt } from '../features/pwa/useInstallPrompt';
import { QuickCapture } from '../features/capture/QuickCapture';
import { DailyPicker } from '../features/daily/DailyPicker';
import { BackupReminder } from '../features/backup/BackupReminder';
import { MarkdownImport } from '../features/markdown/MarkdownImport';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Plus, Settings, Trash2, FileText, Search, Pin, Network } from 'lucide-react';
import { Brand } from '../components/Brand';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { notes, preferences } from '../database';
import type { Note } from '../database/schema';
import { DailyDateConflict, localDate } from '../database/notes';
import { tagKey } from '../database/tags';
import { readTheme, type Theme } from '../features/appearance/theme';
import { type EditorHandle } from '../features/editor/NoteEditor';
const GraphPage = lazy(() => import('../features/links/GraphPage').then(module => ({ default: module.GraphPage })));
const SearchPage = lazy(() => import('../features/search/SearchPage').then(module => ({ default: module.SearchPage })));
const NoteLoader = lazy(() => import('../features/editor/NoteLoader').then(module => ({ default: module.NoteLoader })));
import { SettingsPage } from '../features/settings/SettingsPage';

type View = 'notes' | 'trash' | 'settings' | 'search' | 'graph';
function displayTitle(note: Note) { return note.title.trim() || note.excerpt.split('\n').find(line => line.trim())?.trim() || 'Untitled note'; }
function date(value: number) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(value); }
export function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const install = useInstallPrompt();
  const [view, setView] = useState<View>('notes');
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const navigationLock = useRef(false);
  const [dailyConflict, setDailyConflict] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [inboxOnly, setInboxOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('');
  const editorRef = useRef<EditorHandle>(null);
  const observedNotes = useLiveQuery(async () => ({ scope: view === 'trash' ? 'trash' : 'notes', items: await (view === 'trash' ? notes.listTrash() : notes.list()) }), [view]);
  // A changed live-query dependency can temporarily retain the previous result. Never render it in a different view.
  const allNotes = observedNotes?.scope === (view === 'trash' ? 'trash' : 'notes') ? observedNotes.items : undefined;
  const tagLabels = new Map<string, string>();
  if (view === 'notes') for (const note of allNotes ?? []) for (const tag of note.tags ?? []) if (!tagLabels.has(tagKey(tag))) tagLabels.set(tagKey(tag), tag);
  const collectionLabels = new Map<string, string>();
  if (view === 'notes') for (const note of allNotes ?? []) if (note.collection && !collectionLabels.has(tagKey(note.collection))) collectionLabels.set(tagKey(note.collection), note.collection);
  const collectionOptions = [...collectionLabels].sort((a, b) => a[1].localeCompare(b[1]));
  const tagOptions = [...tagLabels].sort((a, b) => a[1].localeCompare(b[1]));
  const list = view === 'notes' ? allNotes?.filter(note => (!favoritesOnly || note.favorite) && (!inboxOnly || note.inbox) && (!selectedCollection || (note.collection && tagKey(note.collection) === selectedCollection)) && (!selectedTag || note.tags?.some(tag => tagKey(tag) === selectedTag))) : allNotes;
  const settings = useLiveQuery(() => preferences.get(), [], { spellcheck: true });
  useEffect(() => { void preferences.initialize().catch(() => setError('Local storage could not be opened. Your browser may be blocking IndexedDB.')); }, []);
  const leaveEditor = useCallback(async (): Promise<boolean> => {
    if (editorRef.current && !await editorRef.current.flush()) { setError('Your note has unsaved changes. Resolve the save error before leaving.'); return false; }
    setError(''); return true;
  }, []);
  // Prevent edits or overlapping navigation after the flush has started and before the view changes.
  const withEditorLock = useCallback(async (action: () => Promise<void> | void = () => {}, skipFlush = false): Promise<boolean> => {
    if (navigationLock.current || updating) return false;
    navigationLock.current = true;
    flushSync(() => setNavigating(true));
    try {
      if (!skipFlush && !await leaveEditor()) return false;
      await action();
      return true;
    } catch {
      setError('The action could not be completed. Your current note remains in this window.');
      return false;
    } finally {
      navigationLock.current = false;
      flushSync(() => setNavigating(false));
    }
  }, [leaveEditor, updating]);
  const changeView = useCallback(async (next: View) => { await withEditorLock(() => { setSelected(null); setView(next); }); }, [withEditorLock]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!updating && !document.querySelector('[role="dialog"]') && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        void changeView('search');
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [updating, changeView]);
  async function select(id: string) { if (id !== selected) await withEditorLock(() => { setSelected(id); setView('notes'); }); }
  async function create() {
    await withEditorLock(async () => {
      try { const note = await notes.create(); setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(note.id); setView('notes'); }
      catch { setError('Could not create a note. Check your browser’s storage settings and available space.'); }
    });
  }
  async function openToday() {
    await withEditorLock(async () => {
      try { const note = await notes.getOrCreateDaily(localDate(new Date())); setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(note.id); setView('notes'); }
      catch { setError('Could not open today’s note. Check your browser’s storage settings and available space.'); }
    });
  }
  async function openLinked(id: string) {
    await withEditorLock(async () => {
      const target = await notes.get(id);
      if (!target || target.note.deletedAt !== null) { setError('This linked note is unavailable or in the trash.'); return; }
      setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes');
    });
  }
  async function restore(note: Note, mode: 'original' | 'regular' = 'original') {
    setError(''); setDailyConflict(null);
    try { await notes.restore(note.id, note.rev, mode); }
    catch (failure) {
      if (failure instanceof DailyDateConflict) setDailyConflict(note.id);
      else setError('Could not restore this note. It may have changed in another window.');
    }
  }
  return <><div className="workspace" inert={updating || navigating}><a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="workspace-sidebar"><Brand/><div className="sidebar-section-label">YOUR SPACE</div><nav aria-label="Main navigation"><button className={`nav-item ${view === 'notes' ? 'active' : ''}`} onClick={() => void changeView('notes')}><BookOpen size={18}/> All notes</button><button className={`nav-item ${view === 'search' ? 'active' : ''}`} onClick={() => void changeView('search')}><Search size={18}/> Search</button><button className={`nav-item ${view === 'graph' ? 'active' : ''}`} onClick={() => void changeView('graph')}><Network size={18}/> Graph</button><button className={`nav-item ${view === 'trash' ? 'active' : ''}`} onClick={() => void changeView('trash')}><Trash2 size={18}/> Trash</button><button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => void changeView('settings')}><Settings size={18}/> Settings</button></nav><button className="button new-note" onClick={() => void create()}><Plus size={18}/> New note</button><div className="sidebar-bottom"><div className="mini-mark">✳</div><div><strong>Early build</strong><span>Back up regularly</span></div></div></aside>
    <main id="main-content" className={`workspace-main ${selected && view === 'notes' ? 'has-selection' : ''}`}>
      {error && <div className="global-error" role="alert">{error}</div>}
      {view === 'graph' ? <Suspense fallback={<p className="list-message">Opening graph…</p>}><GraphPage onOpen={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/></Suspense> : view === 'search' ? <Suspense fallback={<p className="list-message">Opening search…</p>}><SearchPage onOpen={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/></Suspense> : view === 'settings' ? <SettingsPage theme={theme} onTheme={setTheme} settings={settings} install={install} isIOS={isIOS()}/> : <>
        <section className="note-list-panel" aria-label={view === 'trash' ? 'Trash' : 'All notes'}><header className="list-header"><div><div className="section-eyebrow">{view === 'trash' ? 'YOUR ARCHIVE' : 'YOUR LIBRARY'}</div><h1>{view === 'trash' ? 'Trash' : 'All notes'}<span className="count">{list?.length ?? '–'}</span></h1><p>{view === 'trash' ? 'Notes you’ve set aside.' : 'A little space for everything.'}</p></div>{view === 'notes' ? <div className="list-header-actions"><button className="button secondary today-button" onClick={() => void openToday()}>Today</button><button className="icon-button add-note" aria-label="Create note" onClick={() => void create()}><Plus size={20}/></button></div> : list && list.length > 0 ? <ConfirmDialog trigger={<button className="text-button">Empty trash</button>} title="Empty the trash?" description="Every note in the trash will be permanently deleted, including its saved versions. This cannot be undone." confirmLabel="Empty trash" onConfirm={async () => { await notes.emptyTrash(); }}/> : null}</header>
          {view === 'notes' && <BackupReminder onOpen={() => void changeView('settings')}/>}
          {view === 'notes' && <div className="list-filter"><button type="button" className="filter-toggle" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}>{favoritesOnly ? 'Showing favorites' : 'Show favorites'}</button><button type="button" className="filter-toggle" aria-pressed={inboxOnly} onClick={() => setInboxOnly(value => !value)}>{inboxOnly ? 'Showing inbox' : 'Show inbox'}</button><label className="tag-filter-label" htmlFor="collection-filter">Collection</label><select id="collection-filter" value={selectedCollection} onChange={event => setSelectedCollection(event.target.value)}><option value="">All collections</option>{selectedCollection && !collectionLabels.has(selectedCollection) && <option value={selectedCollection}>{selectedCollection} (no active notes)</option>}{collectionOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><label className="tag-filter-label" htmlFor="tag-filter">Tag</label><select id="tag-filter" value={selectedTag} onChange={event => setSelectedTag(event.target.value)}><option value="">All tags</option>{selectedTag && !tagLabels.has(selectedTag) && <option value={selectedTag}>{selectedTag} (no active notes)</option>}{tagOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><MarkdownImport prepare={() => withEditorLock()} onCreated={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/><QuickCapture prepare={() => withEditorLock()} onCreated={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/><DailyPicker prepare={() => withEditorLock()} onOpenNote={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/></div>}
          {list === undefined ? <p className="list-message">Opening your library…</p> : list.length === 0 ? <div className="list-empty"><span className="empty-icon"><FileText size={20}/></span><h2>{view === 'trash' ? 'Nothing in the trash' : selectedCollection ? 'No notes in this collection' : selectedTag ? 'No notes with this tag' : inboxOnly ? 'Nothing in your inbox' : favoritesOnly ? 'No favorites yet' : 'A fresh page awaits'}</h2><p>{view === 'trash' ? 'Notes you move to trash will appear here.' : selectedCollection ? 'Choose another collection or show all collections.' : selectedTag ? 'Choose another tag or show all tags.' : inboxOnly ? 'Quick captures appear here until you mark them processed.' : favoritesOnly ? 'Star a note to find it here.' : 'Give an idea a place to land. Start with a new note.'}</p>{view === 'notes' && !favoritesOnly && !inboxOnly && !selectedTag && !selectedCollection && <button className="text-button" onClick={() => void create()}>Create a note <span aria-hidden="true">→</span></button>}</div> : <div className="note-list">{list.map(note => view === 'trash' ? <article className="note-row trashed" key={note.id}><div className="note-row-heading">{displayTitle(note)}</div><p>{note.excerpt || 'No additional text'}</p><div className="row-bottom"><time>{date(note.updatedAt)}</time><span className="trash-actions"><button className="text-button" onClick={() => void restore(note)}>Restore</button><ConfirmDialog trigger={<button className="text-button delete-link">Delete permanently</button>} title="Delete this note permanently?" description="This note and its saved versions will be permanently deleted. This cannot be undone." confirmLabel="Delete note" onConfirm={async () => { await notes.deleteForever(note.id, note.rev); }}/></span></div>{dailyConflict === note.id && <div className="daily-conflict" role="alert"><p>An active daily note already exists for this date. Restore this one as a regular note to keep both; it will no longer be linked to that date.</p><button className="button secondary" onClick={() => void restore(note, 'regular')}>Restore as regular note</button></div>}</article> : <button className={`note-row ${selected === note.id ? 'selected' : ''}`} key={note.id} onClick={() => void select(note.id)}><span className="note-row-heading">{displayTitle(note)} {note.pinned && <Pin size={14} aria-label="Pinned"/>}</span><span className="note-excerpt">{note.excerpt || 'No additional text'}</span><span className="row-bottom"><time>{date(note.updatedAt)}</time><FileText size={14}/></span></button>)}</div>}
          <div className="list-footer">EARLY BUILD · BACK UP REGULARLY <span>✳</span></div></section>
        {view === 'notes' && <div className="detail-pane">{selected ? <Suspense fallback={<div className="detail-empty">Opening editor…</div>}><NoteLoader key={selected} id={selected} ref={editorRef} spellcheck={settings.spellcheck} onClose={() => { void withEditorLock(() => setSelected(null)); }} runGuarded={withEditorLock} onOpenLink={id => { void openLinked(id); }} onTrashed={() => setSelected(null)} onCopy={id => { setSelected(id); setView('notes'); setError(''); }}/></Suspense> : <div className="detail-empty"><div className="empty-detail-mark"><BookOpen size={26}/></div><span className="section-eyebrow">A SPACE TO THINK</span><h2>Every thought has<br/><em>a place here.</em></h2><p>Select a note or begin with a fresh page.</p><button className="button secondary" onClick={() => void create()}><Plus size={17}/> New note</button></div>}</div>}
      </>}
    </main><nav className="mobile-nav" aria-label="Mobile navigation"><button className={view === 'notes' ? 'active' : ''} onClick={() => void changeView('notes')}><BookOpen size={20}/><span>Notes</span></button><button className="mobile-add" aria-label="New note" onClick={() => void create()}><Plus size={23}/></button><button className={view === 'search' ? 'active' : ''} onClick={() => void changeView('search')}><Search size={20}/><span>Search</span></button><button className={view === 'graph' ? 'active' : ''} onClick={() => void changeView('graph')}><Network size={20}/><span>Graph</span></button><button className={view === 'trash' ? 'active' : ''} onClick={() => void changeView('trash')}><Trash2 size={20}/><span>Trash</span></button><button className={view === 'settings' ? 'active' : ''} onClick={() => void changeView('settings')}><Settings size={20}/><span>Settings</span></button></nav>
    <PwaStatus prepareReload={async () => { if (navigationLock.current) return false; flushSync(() => setUpdating(true)); if (await leaveEditor()) return true; setUpdating(false); return false; }} cancelReload={() => setUpdating(false)}/>
  </div>{(updating || navigating) && <div className="update-overlay" role="status">{updating ? 'Saving and applying the update…' : 'Saving and opening…'}</div>}</>;
}
