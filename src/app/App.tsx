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
import { Tutorial, tutorialSteps } from '../features/tutorial/Tutorial';

type View = 'notes' | 'trash' | 'settings' | 'search' | 'graph';
function displayTitle(note: Note) { return note.title.trim() || note.excerpt.split('\n').find(line => line.trim())?.trim() || 'Unbenannte Notiz'; }
function date(value: number) { return new Intl.DateTimeFormat('de-DE', { month: 'short', day: 'numeric', year: 'numeric' }).format(value); }
export function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const install = useInstallPrompt();
  const [view, setView] = useState<View>('notes');
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [tutorialBusy, setTutorialBusy] = useState(false);
  const tutorialLock = useRef(false);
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
  useEffect(() => { void preferences.initialize().catch(() => setError('Der lokale Speicher konnte nicht geöffnet werden. Prüfe die Browsereinstellungen.')); }, []);
  const leaveEditor = useCallback(async (): Promise<boolean> => {
    if (editorRef.current && !await editorRef.current.flush()) { setError('Deine Notiz enthält ungespeicherte Änderungen. Behebe den Speicherfehler, bevor du fortfährst.'); return false; }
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
      setError('Die Aktion ist fehlgeschlagen. Deine Notiz bleibt in diesem Fenster.');
      return false;
    } finally {
      navigationLock.current = false;
      flushSync(() => setNavigating(false));
    }
  }, [leaveEditor, updating]);
  const changeView = useCallback(async (next: View) => withEditorLock(() => { setSelected(null); setView(next); }), [withEditorLock]);
  async function moveTutorial(step: number) {
    const target = tutorialSteps[step];
    if (!target || tutorialLock.current) return;
    tutorialLock.current = true; setTutorialBusy(true);
    try { if (await changeView(target.view)) { setTutorialStep(step); window.scrollTo({ top: 0 }); } }
    finally { tutorialLock.current = false; setTutorialBusy(false); }
  }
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
      catch { setError('Die Notiz konnte nicht erstellt werden. Prüfe den Browserspeicher.'); }
    });
  }
  async function openToday() {
    await withEditorLock(async () => {
      try { const note = await notes.getOrCreateDaily(localDate(new Date())); setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(note.id); setView('notes'); }
      catch { setError('Die Tagesnotiz konnte nicht geöffnet werden. Prüfe den Browserspeicher.'); }
    });
  }
  async function openLinked(id: string) {
    await withEditorLock(async () => {
      const target = await notes.get(id);
      if (!target || target.note.deletedAt !== null) { setError('Die verknüpfte Notiz ist nicht verfügbar oder im Papierkorb.'); return; }
      setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes');
    });
  }
  async function restore(note: Note, mode: 'original' | 'regular' = 'original') {
    setError(''); setDailyConflict(null);
    try { await notes.restore(note.id, note.rev, mode); }
    catch (failure) {
      if (failure instanceof DailyDateConflict) setDailyConflict(note.id);
      else setError('Die Notiz konnte nicht wiederhergestellt werden. Sie wurde möglicherweise anderswo geändert.');
    }
  }
  return <><div className="workspace" data-tutorial={tutorialStep === null ? undefined : tutorialSteps[tutorialStep]?.id} inert={updating || navigating}>{tutorialStep !== null && <Tutorial step={tutorialStep} offRoute={tutorialSteps[tutorialStep]?.view !== view} busy={tutorialBusy} onMove={step => void moveTutorial(step)} onClose={() => { setTutorialStep(null); document.getElementById('main-content')?.focus(); }}/>}<a className="skip-link" href="#main-content">Zum Inhalt springen</a>
    <aside className="workspace-sidebar"><Brand/><div className="sidebar-section-label">DEIN BEREICH</div><nav aria-label="Hauptnavigation"><button className={`nav-item ${view === 'notes' ? 'active' : ''}`} onClick={() => void changeView('notes')}><BookOpen size={18}/> Alle Notizen</button><button className={`nav-item ${view === 'search' ? 'active' : ''}`} onClick={() => void changeView('search')}><Search size={18}/> Suche</button><button className={`nav-item ${view === 'graph' ? 'active' : ''}`} onClick={() => void changeView('graph')}><Network size={18}/> Verbindungen</button><button className={`nav-item ${view === 'trash' ? 'active' : ''}`} onClick={() => void changeView('trash')}><Trash2 size={18}/> Papierkorb</button><button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => void changeView('settings')}><Settings size={18}/> Einstellungen</button></nav><button className="button new-note" onClick={() => void create()}><Plus size={18}/> Neue Notiz</button><div className="sidebar-bottom"><div className="mini-mark">✳</div><div><strong>Frühe Version</strong><span>Regelmäßig sichern</span></div></div></aside>
    <main id="main-content" tabIndex={-1} className={`workspace-main ${selected && view === 'notes' ? 'has-selection' : ''}`}>
      {error && <div className="global-error" role="alert">{error}</div>}
      {view === 'graph' ? <Suspense fallback={<p className="list-message">Verbindungen werden geladen…</p>}><GraphPage onOpen={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/></Suspense> : view === 'search' ? <Suspense fallback={<p className="list-message">Suche wird geladen…</p>}><SearchPage autoFocus={tutorialStep === null} onOpen={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/></Suspense> : view === 'settings' ? <SettingsPage onStartTutorial={() => void moveTutorial(0)} theme={theme} onTheme={setTheme} settings={settings} install={install} isIOS={isIOS()}/> : <>
        <section className="note-list-panel" aria-label={view === 'trash' ? 'Papierkorb' : 'Alle Notizen'}><header className="list-header"><div><div className="section-eyebrow">{view === 'trash' ? 'PAPIERKORB' : 'DEINE NOTIZEN'}</div><h1>{view === 'trash' ? 'Papierkorb' : 'Alle Notizen'}<span className="count">{list?.length ?? '–'}</span></h1><p>{view === 'trash' ? 'Hier liegen gelöschte Notizen.' : 'Deine Gedanken an einem Ort.'}</p></div>{view === 'notes' ? <div className="list-header-actions"><button className="button secondary today-button" onClick={() => void openToday()}>Heute</button><button className="icon-button add-note" aria-label="Notiz erstellen" onClick={() => void create()}><Plus size={20}/></button></div> : list && list.length > 0 ? <ConfirmDialog trigger={<button className="text-button">Papierkorb leeren</button>} title="Papierkorb leeren?" description="Alle Notizen im Papierkorb und ihre Versionen werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden." confirmLabel="Papierkorb leeren" onConfirm={async () => { await notes.emptyTrash(); }}/> : null}</header>
          {view === 'notes' && <BackupReminder onOpen={() => void changeView('settings')}/>}
          {view === 'notes' && <div className="list-filter">
            <QuickCapture prepare={() => withEditorLock()} onCreated={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/>
            <button type="button" className="filter-toggle" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}>Favoriten</button>
            <button type="button" className="filter-toggle" aria-pressed={inboxOnly} onClick={() => setInboxOnly(value => !value)}>Eingang</button>
            <details className="more-controls"><summary>Filter &amp; mehr{(selectedCollection || selectedTag) && <span> · aktiv</span>}</summary><div className="more-controls-content">
              <label className="tag-filter-label" htmlFor="collection-filter">Sammlung</label><select id="collection-filter" value={selectedCollection} onChange={event => setSelectedCollection(event.target.value)}><option value="">Alle Sammlungen</option>{selectedCollection && !collectionLabels.has(selectedCollection) && <option value={selectedCollection}>{selectedCollection} (keine aktiven Notizen)</option>}{collectionOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
              <label className="tag-filter-label" htmlFor="tag-filter">Tag</label><select id="tag-filter" value={selectedTag} onChange={event => setSelectedTag(event.target.value)}><option value="">Alle Tags</option>{selectedTag && !tagLabels.has(selectedTag) && <option value={selectedTag}>{selectedTag} (keine aktiven Notizen)</option>}{tagOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
              <MarkdownImport prepare={() => withEditorLock()} onCreated={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/>
              <DailyPicker prepare={() => withEditorLock()} onOpenNote={id => { setFavoritesOnly(false); setInboxOnly(false); setSelectedTag(''); setSelectedCollection(''); setSelected(id); setView('notes'); }}/>
            </div></details>
          </div>}
          {list === undefined ? <p className="list-message">Notizen werden geladen…</p> : list.length === 0 ? <div className="list-empty"><span className="empty-icon"><FileText size={20}/></span><h2>{view === 'trash' ? 'Papierkorb ist leer' : selectedCollection ? 'Keine Notizen in dieser Sammlung' : selectedTag ? 'Keine Notizen mit diesem Tag' : inboxOnly ? 'Eingang ist leer' : favoritesOnly ? 'Noch keine Favoriten' : 'Bereit für deine erste Notiz'}</h2><p>{view === 'trash' ? 'Gelöschte Notizen erscheinen hier.' : selectedCollection ? 'Wähle eine andere Sammlung oder zeige alle an.' : selectedTag ? 'Wähle einen anderen Tag oder zeige alle an.' : inboxOnly ? 'Schnell erfasste Ideen bleiben hier, bis du sie bearbeitest.' : favoritesOnly ? 'Markiere eine Notiz mit einem Stern.' : 'Halte deinen ersten Gedanken fest.'}</p>{view === 'notes' && !favoritesOnly && !inboxOnly && !selectedTag && !selectedCollection && <button className="text-button" onClick={() => void create()}>Erste Notiz schreiben <span aria-hidden="true">→</span></button>}</div> : <div className="note-list">{list.map(note => view === 'trash' ? <article className="note-row trashed" key={note.id}><div className="note-row-heading">{displayTitle(note)}</div><p>{note.excerpt || 'Kein weiterer Text'}</p><div className="row-bottom"><time>{date(note.updatedAt)}</time><span className="trash-actions"><button className="text-button" onClick={() => void restore(note)}>Wiederherstellen</button><ConfirmDialog trigger={<button className="text-button delete-link">Endgültig löschen</button>} title="Notiz endgültig löschen?" description="Diese Notiz und ihre Versionen werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden." confirmLabel="Notiz löschen" onConfirm={async () => { await notes.deleteForever(note.id, note.rev); }}/></span></div>{dailyConflict === note.id && <div className="daily-conflict" role="alert"><p>Für dieses Datum gibt es bereits eine Tagesnotiz. Stelle diese als normale Notiz wieder her, um beide zu behalten.</p><button className="button secondary" onClick={() => void restore(note, 'regular')}>Als normale Notiz wiederherstellen</button></div>}</article> : <button className={`note-row ${selected === note.id ? 'selected' : ''}`} key={note.id} onClick={() => void select(note.id)}><span className="note-row-heading">{displayTitle(note)} {note.pinned && <Pin size={14} aria-label="Angepinnt"/>}</span><span className="note-excerpt">{note.excerpt || 'Kein weiterer Text'}</span><span className="row-bottom"><time>{date(note.updatedAt)}</time><FileText size={14}/></span></button>)}</div>}
          <div className="list-footer">FRÜHE VERSION · REGELMÄSSIG SICHERN <span>✳</span></div></section>
        {view === 'notes' && <div className="detail-pane">{selected ? <Suspense fallback={<div className="detail-empty">Editor wird geöffnet…</div>}><NoteLoader key={selected} id={selected} ref={editorRef} spellcheck={settings.spellcheck} onClose={() => { void withEditorLock(() => setSelected(null)); }} runGuarded={withEditorLock} onOpenLink={id => { void openLinked(id); }} onTrashed={() => setSelected(null)} onCopy={id => { setSelected(id); setView('notes'); setError(''); }}/></Suspense> : <div className="detail-empty"><div className="empty-detail-mark"><BookOpen size={26}/></div><span className="section-eyebrow">RAUM FÜR GEDANKEN</span><h2>Jeder Gedanke<br/><em>hat hier Platz.</em></h2><p>Wähle eine Notiz oder erstelle eine neue.</p><button className="button secondary" onClick={() => void create()}><Plus size={17}/> Neue Notiz</button></div>}</div>}
      </>}
    </main><nav className="mobile-nav" aria-label="Mobile Navigation"><button className={view === 'notes' ? 'active' : ''} onClick={() => void changeView('notes')}><BookOpen size={20}/><span>Notizen</span></button><button className="mobile-add" aria-label="Neue Notiz" onClick={() => void create()}><Plus size={23}/></button><button className={view === 'search' ? 'active' : ''} onClick={() => void changeView('search')}><Search size={20}/><span>Suche</span></button><button aria-label="Netz – Verbindungen" className={view === 'graph' ? 'active' : ''} onClick={() => void changeView('graph')}><Network size={20}/><span>Netz</span></button><button className={view === 'trash' ? 'active' : ''} onClick={() => void changeView('trash')}><Trash2 size={20}/><span>Papierkorb</span></button><button aria-label="Optionen – Einstellungen" className={view === 'settings' ? 'active' : ''} onClick={() => void changeView('settings')}><Settings size={20}/><span>Optionen</span></button></nav>
    <PwaStatus prepareReload={async () => { if (navigationLock.current) return false; flushSync(() => setUpdating(true)); if (await leaveEditor()) return true; setUpdating(false); return false; }} cancelReload={() => setUpdating(false)}/>
  </div>{(updating || navigating) && <div className="update-overlay" role="status">{updating ? 'Änderungen speichern und Update anwenden…' : 'Speichern und öffnen…'}</div>}</>;
}
