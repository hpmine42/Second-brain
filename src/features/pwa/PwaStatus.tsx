import { useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaStatus({ prepareReload, cancelReload }: { prepareReload: () => Promise<boolean>; cancelReload: () => void }) {
  const approved = useRef(false);
  const activated = useRef(false);
  const [otherTabUpdate, setOtherTabUpdate] = useState(false);
  const [error, setError] = useState('');
  const { offlineReady: [offlineReady, setOfflineReady], needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onNeedReload() {
      activated.current = true;
      if (approved.current) window.location.reload();
      else setOtherTabUpdate(true);
    },
    onRegisterError() { setError('Die Offline-Einrichtung ist fehlgeschlagen. Zum Öffnen wird möglicherweise eine Verbindung benötigt.'); },
  });
  async function update() {
    setError('');
    if (!await prepareReload()) return;
    approved.current = true;
    if (activated.current) { window.location.reload(); return; }
    try {
      await updateServiceWorker(true);
      window.setTimeout(() => {
        if (approved.current && !activated.current) { approved.current = false; cancelReload(); setError('Das Update wurde nicht abgeschlossen. Deine Notizen bleiben im Browser. Versuche es später erneut.'); }
      }, 10000);
    }
    catch { approved.current = false; cancelReload(); setError('Das Update konnte nicht angewendet werden. Deine Notizen bleiben im Browser. Versuche es später erneut.'); }
  }
  if (!offlineReady && !needRefresh && !otherTabUpdate && !error) return null;
  return <aside className="pwa-notice" aria-label="Offline und Updates" role="status">
    <span>{error || (needRefresh || otherTabUpdate ? 'Ein Update ist verfügbar.' : 'Auf diesem Gerät offline verfügbar.')}</span>
    {(needRefresh || otherTabUpdate) && <button className="text-button" onClick={() => void update()}>Speichern und neu laden</button>}
    <button className="text-button" onClick={() => { setOfflineReady(false); setNeedRefresh(false); setOtherTabUpdate(false); setError(''); }}>Schließen</button>
  </aside>;
}
