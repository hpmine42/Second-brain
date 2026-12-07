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
    onRegisterError() { setError('Offline setup failed. You may need a connection to reopen the app.'); },
  });
  async function update() {
    setError('');
    if (!await prepareReload()) return;
    approved.current = true;
    if (activated.current) { window.location.reload(); return; }
    try {
      await updateServiceWorker(true);
      window.setTimeout(() => {
        if (approved.current && !activated.current) { approved.current = false; cancelReload(); setError('The update did not finish. Your notes remain in this browser; try again later.'); }
      }, 10000);
    }
    catch { approved.current = false; cancelReload(); setError('The update could not be applied. Your notes remain in this browser; try again later.'); }
  }
  if (!offlineReady && !needRefresh && !otherTabUpdate && !error) return null;
  return <aside className="pwa-notice" aria-label="Offline and updates" role="status">
    <span>{error || (needRefresh || otherTabUpdate ? 'An update is ready.' : 'Ready to open offline on this device.')}</span>
    {(needRefresh || otherTabUpdate) && <button className="text-button" onClick={() => void update()}>Save and reload</button>}
    <button className="text-button" onClick={() => { setOfflineReady(false); setNeedRefresh(false); setOtherTabUpdate(false); setError(''); }}>Dismiss</button>
  </aside>;
}
