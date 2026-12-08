import { lazy, Suspense, useEffect, useState } from 'react';
const BackupPanel = lazy(() => import('../backup/BackupPanel').then(module => ({ default: module.BackupPanel })));
import { preferences } from '../../database';
import { applyTheme, themes, type Theme } from '../appearance/theme';
import { requestPersistence, storageDetails, type StorageDetails } from '../appearance/storage';
import { CollectionManager } from '../collections/CollectionManager';
import { TagManager } from '../tags/TagManager';
import type { Settings } from '../../database/preferences';
interface Props { theme: Theme; onTheme: (theme: Theme) => void; settings: Settings; install: { available: boolean; install: () => Promise<void> }; isIOS: boolean; }
export function SettingsPage({ theme, onTheme, settings, install, isIOS }: Props) {
  const [storage, setStorage] = useState<StorageDetails | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void storageDetails().then(setStorage).catch(() => setError('Storage information is unavailable in this browser.')); }, []);
  async function changeSpellcheck(value: boolean) {
    setError('');
    try { await preferences.set({ ...settings, spellcheck: value }); } catch { setError('Could not save this setting.'); }
  }
  async function persist() {
    setError('');
    try { await requestPersistence(); setStorage(await storageDetails()); } catch { setError('Could not request persistent storage.'); }
  }
  function format(bytes: number | undefined) { return bytes === undefined ? 'Unavailable' : new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024) + ' MB'; }
  return <section className="settings-page"><div className="section-eyebrow">YOUR PREFERENCES</div><h1>Settings</h1><p className="section-intro">Make this space feel like yours.</p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    <div className="settings-group"><h2>Appearance</h2><div className="setting-row"><span><label htmlFor="theme-setting"><strong>Theme</strong></label><small>Choose your preferred reading light.</small></span><select id="theme-setting" value={theme} onChange={event => { const value = themes.find(item => item === event.target.value); if (value) { applyTheme(value); onTheme(value); } }}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div></div>
    <div className="settings-group"><h2>Editor</h2><div className="setting-row"><span><label htmlFor="spellcheck-setting"><strong>Spellcheck</strong></label><small>Use your browser’s spelling suggestions.</small></span><input id="spellcheck-setting" type="checkbox" checked={settings.spellcheck} onChange={event => void changeSpellcheck(event.target.checked)}/></div></div>
    {(install.available || isIOS) && <div className="settings-group"><h2>Install</h2>{install.available ? <><p>Install Second Brain for easier access from this device.</p><button className="button secondary" onClick={() => void install.install().catch(() => setError('Installation could not be started.'))}>Install app</button></> : <p>In Safari, use Share, then Add to Home Screen. Availability and wording vary by iOS version.</p>}</div>}
    <TagManager/>
    <CollectionManager/>
    <Suspense fallback={<p>Opening backup tools…</p>}><BackupPanel theme={theme}/></Suspense>
    <div className="settings-group"><h2>Storage &amp; privacy</h2><p>Your notes stay in this browser. They do not sync and are not encrypted at rest. Browser storage can be cleared or evicted; regularly export backups and verify the downloaded files. This is an early build; do not rely on it for irreplaceable information.</p><p>Used: {storage ? format(storage.usage) : 'Checking…'} · Quota: {storage ? format(storage.quota) : 'Checking…'}</p><p>Persistent storage: {storage?.persistent === true ? 'Granted' : storage?.persistent === false ? 'Not granted' : 'Unavailable or checking'}</p>{storage?.persistent === false && <button className="button secondary" onClick={() => void persist()}>Request persistent storage</button>}<p>On iPhone and iPad, installing a finished app to the Home Screen can help, but no browser storage is a substitute for a backup.</p></div>
  </section>;
}
