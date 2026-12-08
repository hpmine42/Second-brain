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
  useEffect(() => { void service.lastExportStarted().then(setLastExport).catch(() => setError('Could not read backup information.')); }, []);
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
      catch { setError('The download was started, but its date could not be recorded. Verify the file was saved.'); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not prepare the backup.'); }
    finally { setBusy(false); }
  }
  async function readFile(file: File | undefined) {
    setPreview(null); setResult(null); setError('');
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) { setError('Backup is larger than the 25 MB limit.'); if (input.current) input.current.value = ''; return; }
    setBusy(true);
    try { setPreview(parseBackup(await file.text())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not read this backup.'); if (input.current) input.current.value = ''; }
    finally { setBusy(false); }
  }
  async function importFile() {
    if (!preview) return;
    setBusy(true); setError('');
    try { setResult(await service.importCopies(preview)); setPreview(null); if (input.current) input.current.value = ''; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Import failed; no changes were made.'); }
    finally { setBusy(false); }
  }
  return <div className="settings-group"><h2>Backups</h2>
    <p>Download a JSON backup of saved notes, trash, versions, attachments and editor settings. Unsaved drafts in other windows are not included. Keep the file somewhere safe and verify that it was saved; it is not encrypted.</p>
    <button className="button secondary" type="button" onClick={() => void download()} disabled={busy}>Download backup</button>
    <p>Last download started: {lastExport === null ? 'Never' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(lastExport)}. A started download does not guarantee a saved file.</p>
    <label className="backup-file-label" htmlFor="backup-file">Choose a backup to import</label><input id="backup-file" ref={input} type="file" accept=".json,application/json" disabled={busy} onChange={event => void readFile(event.currentTarget.files?.[0])}/>
    {preview && <div className="backup-preview"><strong>Backup preview</strong><p>Exported {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(preview.exportedAt)} · {preview.counts.notes} notes · {preview.counts.versions} saved versions · {preview.formatVersion === 7 || preview.formatVersion === 8 ? preview.counts.attachments : 0} attachments.</p><p>Existing notes are never overwritten. Matching IDs are imported as copies; duplicate daily notes become regular notes. Device metadata and the theme are informational only and are not restored. Existing settings stay unchanged.</p><button className="button" disabled={busy} type="button" onClick={() => void importFile()}>Import notes</button><button className="button secondary" disabled={busy} type="button" onClick={() => { setPreview(null); if (input.current) input.current.value = ''; }}>Cancel</button></div>}
    {result && <p role="status">Imported {result.imported} notes; {result.copied} had matching IDs and were saved as copies. {result.convertedDailies} duplicate daily notes became regular notes.</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
  </div>;
}
