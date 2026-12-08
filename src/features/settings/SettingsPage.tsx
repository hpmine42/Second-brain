import { lazy, Suspense, useEffect, useState } from 'react';
const BackupPanel = lazy(() => import('../backup/BackupPanel').then(module => ({ default: module.BackupPanel })));
import { preferences } from '../../database';
import { applyTheme, themes, type Theme } from '../appearance/theme';
import { requestPersistence, storageDetails, type StorageDetails } from '../appearance/storage';
import { CollectionManager } from '../collections/CollectionManager';
import { TagManager } from '../tags/TagManager';
import type { Settings } from '../../database/preferences';
interface Props { onStartTutorial: () => void; theme: Theme; onTheme: (theme: Theme) => void; settings: Settings; install: { available: boolean; install: () => Promise<void> }; isIOS: boolean; }
export function SettingsPage({ onStartTutorial, theme, onTheme, settings, install, isIOS }: Props) {
  const [storage, setStorage] = useState<StorageDetails | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void storageDetails().then(setStorage).catch(() => setError('Speicherinformationen sind in diesem Browser nicht verfügbar.')); }, []);
  async function changeSpellcheck(value: boolean) {
    setError('');
    try { await preferences.set({ ...settings, spellcheck: value }); } catch { setError('Die Einstellung konnte nicht gespeichert werden.'); }
  }
  async function persist() {
    setError('');
    try { await requestPersistence(); setStorage(await storageDetails()); } catch { setError('Dauerhafter Speicher konnte nicht angefragt werden.'); }
  }
  function format(bytes: number | undefined) { return bytes === undefined ? 'Nicht verfügbar' : new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024) + ' MB'; }
  return <section className="settings-page"><div className="section-eyebrow">DEINE EINSTELLUNGEN</div><h1>Einstellungen</h1><p className="section-intro">Passe die App an dich an.</p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    <div className="settings-group tutorial-setting"><h2>Anleitung</h2><p>Lerne die wichtigsten Funktionen kennen.</p><button type="button" className="button secondary" onClick={onStartTutorial}>Anleitung starten</button></div>
    <div className="settings-group"><h2>Darstellung</h2><div className="setting-row"><span><label htmlFor="theme-setting"><strong>Design</strong></label><small>Wähle ein helles oder dunkles Design.</small></span><select id="theme-setting" value={theme} onChange={event => { const value = themes.find(item => item === event.target.value); if (value) { applyTheme(value); onTheme(value); } }}><option value="system">System</option><option value="light">Hell</option><option value="dark">Dunkel</option></select></div></div>
    <div className="settings-group"><h2>Editor</h2><div className="setting-row"><span><label htmlFor="spellcheck-setting"><strong>Rechtschreibprüfung</strong></label><small>Nutze die Rechtschreibprüfung deines Browsers.</small></span><input id="spellcheck-setting" type="checkbox" checked={settings.spellcheck} onChange={event => void changeSpellcheck(event.target.checked)}/></div></div>
    {(install.available || isIOS) && <div className="settings-group"><h2>Installieren</h2>{install.available ? <><p>Installiere Second Brain für schnellen Zugriff.</p><button className="button secondary" onClick={() => void install.install().catch(() => setError('Die Installation konnte nicht gestartet werden.'))}>App installieren</button></> : <p>In Safari: Teilen und dann „Zum Home-Bildschirm“. Die Bezeichnung kann abweichen.</p>}</div>}
    <TagManager/>
    <CollectionManager/>
    <Suspense fallback={<p>Sicherungen werden geladen…</p>}><BackupPanel theme={theme}/></Suspense>
    <div className="settings-group"><h2>Speicher &amp; Datenschutz</h2><p>Deine Notizen bleiben unverschlüsselt in diesem Browser und werden nicht synchronisiert. Browserdaten können gelöscht werden. Sichere regelmäßig und prüfe die Datei. Diese frühe Version ist nicht für unersetzliche Daten geeignet.</p><p>Belegt: {storage ? format(storage.usage) : 'Wird geprüft…'} · Kontingent: {storage ? format(storage.quota) : 'Wird geprüft…'}</p><p>Dauerhafter Speicher: {storage?.persistent === true ? 'Gewährt' : storage?.persistent === false ? 'Nicht gewährt' : 'Nicht verfügbar oder wird geprüft'}</p>{storage?.persistent === false && <button className="button secondary" onClick={() => void persist()}>Dauerhaften Speicher anfragen</button>}<p>Auf iPhone und iPad kann die Installation helfen. Sie ersetzt keine Sicherung.</p></div>
  </section>;
}
