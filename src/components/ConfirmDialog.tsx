import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
interface Props { trigger: ReactNode; title: string; description: string; confirmLabel: string; onConfirm: () => Promise<void>; }
export function ConfirmDialog({ trigger, title, description, confirmLabel, onConfirm }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    setBusy(true); setError('');
    try { await onConfirm(); setOpen(false); }
    catch { setError('Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content">
      <Dialog.Title className="dialog-title">{title}</Dialog.Title><Dialog.Description className="dialog-description">{description}</Dialog.Description>
      {error && <p role="alert" className="dialog-error">{error}</p>}
      <div className="dialog-actions"><Dialog.Close asChild><button type="button" className="button secondary" disabled={busy}>Abbrechen</button></Dialog.Close><button type="button" className="button destructive" disabled={busy} onClick={() => void confirm()}>{busy ? 'Wird ausgeführt…' : confirmLabel}</button></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
