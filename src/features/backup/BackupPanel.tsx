import { displayError } from '../../utils/displayError';
import { useEffect, useRef, useState } from 'react';
import { database } from '../../database';
import { BackupRepository, MAX_BACKUP_BYTES, parseBackup, type Backup, type ImportResult } from '../../database/backup';
import type { Theme } from '../appearance/theme';

const service = new BackupRepository(database);
export function BackupPanel({ theme }: { theme: Theme }) {
  const [lastExport, setLastExport] = useState<number | null>(null);
  const [preview, setPreview] = useState<Backup | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { void service.lastExportStarted().then(setLastExport).catch(() => setError('Informationen zur Sicherung konnten nicht gelesen werden.')); }, []);
  async function download() {
    setBusy(true); setError(''); setResult(null);
    try {
      const backup = await service.export(theme);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `second-brain-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      try { await service.markExportStarted(); setLastExport(await service.lastExportStarted()); }
      catch { setError('Der Download wurde gestartet, sein Datum konnte aber nicht gespeichert werden. Prüfe die Datei.'); }
    } catch (cause) { setError(displayError(cause, 'Die Sicherung konnte nicht erstellt werden.')); }
    finally { setBusy(false); }
  }
  async function readFile(file: File | undefined) {
    setPreview(null); setResult(null); setError('');
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { setError('Die Sicherung überschreitet 25 MB.'); if (input.current) input.current.value = ''; return; }
    setBusy(true);
    try { setPreview(parseBackup(await file.text())); }
    catch (cause) { setError(displayError(cause, 'Die Sicherung konnte nicht gelesen werden. Prüfe die Datei; deine Notizen bleiben unverändert.')); if (input.current) input.current.value = ''; }
    finally { setBusy(false); }
  }
  async function importFile() {
    if (!preview) return;
    setBusy(true); setError('');
    try { setResult(await service.importCopies(preview)); setPreview(null); if (input.current) input.current.value = ''; }
    catch (cause) { setError(displayError(cause, 'Der Import ist fehlgeschlagen. Es wurde nichts geändert.')); }
    finally { setBusy(false); }
  }
  return <div className="settings-group backup-settings"><h2>Sicherungen</h2>
    <p>Sichere Notizen, Papierkorb, Versionen, Anhänge und Einstellungen als JSON. Ungespeicherte Entwürfe aus anderen Fenstern fehlen. Bewahre die Datei sicher auf und prüfe den Download. Sie ist nicht verschlüsselt.</p>
    <button className="button secondary" type="button" onClick={() => void download()} disabled={busy}>Sicherung herunterladen</button>
    <p>Letzter gestarteter Download: {lastExport === null ? 'Nie' : new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(lastExport)}. Prüfe, ob die Datei gespeichert wurde.</p>
    <label className="backup-file-label" htmlFor="backup-file">Sicherung zum Import auswählen</label><input id="backup-file" ref={input} type="file" accept=".json,application/json" disabled={busy} onChange={event => void readFile(event.currentTarget.files?.[0])}/>
    {preview && <div className="backup-preview"><strong>Vorschau der Sicherung</strong><p>Exportiert {new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(preview.exportedAt)} · {preview.counts.notes} {preview.counts.notes === 1 ? 'Notiz' : 'Notizen'} · {preview.counts.versions} gespeicherte Versionen · {preview.formatVersion === 7 || preview.formatVersion === 8 ? preview.counts.attachments : 0} Anhänge.</p><p>Bestehende Notizen werden nicht überschrieben. Gleiche IDs werden als Kopien importiert; doppelte Tagesnotizen werden normale Notizen. Design und Einstellungen bleiben unverändert.</p><button className="button" disabled={busy} type="button" onClick={() => void importFile()}>Notizen importieren</button><button className="button secondary" disabled={busy} type="button" onClick={() => { setPreview(null); if (input.current) input.current.value = ''; }}>Abbrechen</button></div>}
    {result && <p role="status">Importiert: {result.imported} {result.imported === 1 ? 'Notiz' : 'Notizen'}; {result.copied} mit gleichen IDs wurden als Kopien gespeichert. {result.convertedDailies} doppelte Tagesnotizen wurden zu normalen Notizen.</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
  </div>;
}
