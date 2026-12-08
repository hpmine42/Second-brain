import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { database } from '../../database';

export const REMINDER_INTERVAL = 7 * 24 * 60 * 60 * 1000;
/** Future/invalid timestamps cannot establish that a recent download was started. */
export function backupReminderDue(count: number, last: unknown, now: number): boolean {
  return count > 0 && (typeof last !== 'number' || !Number.isFinite(last) || last < 0 || last > now || now - last >= REMINDER_INTERVAL);
}

export function BackupReminder({ onOpen }: { onOpen: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState(false);
  const status = useLiveQuery(async () => {
    const [count, entry] = await Promise.all([database.notes.count(), database.meta.get('lastExportStarted')]);
    return { count, last: entry?.value, checkedAt: Date.now() };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!status || dismissed || !backupReminderDue(status.count, status.last, Math.max(now, status.checkedAt))) return null;
  return <aside className="backup-reminder" aria-label="Sicherungserinnerung"><strong>Denk an deine Sicherung</strong><p>Sichere regelmäßig und prüfe die Datei. Downloads sind nicht verschlüsselt.</p><div><button type="button" className="text-button" onClick={onOpen}>Sicherung öffnen</button><button type="button" className="text-button" onClick={() => setDismissed(true)}>Später</button></div></aside>;
}
