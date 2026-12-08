import { useEffect, useRef } from 'react';
export type TutorialView = 'notes' | 'search' | 'graph' | 'trash' | 'settings';
export const tutorialSteps: { id: string; view: TutorialView; title: string; text: string }[] = [
  { id: 'notes', view: 'notes', title: 'Deine Notizen', text: 'Hier findest du alle Notizen. Tippe eine an, um sie zu öffnen.' },
  { id: 'create', view: 'notes', title: 'Notiz erstellen', text: 'Mit dem Plus erstellst du eine Notiz. Änderungen werden automatisch gespeichert.' },
  { id: 'capture', view: 'notes', title: 'Idee festhalten', text: 'Mit Schnellerfassung landet eine Idee direkt im Eingang.' },
  { id: 'organize', view: 'notes', title: 'Ordnen und verknüpfen', text: 'Unter dem Notiztext findest du Tags, Sammlungen und Verbindungen.' },
  { id: 'daily', view: 'notes', title: 'Tagesnotizen', text: 'Mit Heute öffnest du eine Tagesnotiz. Weitere Daten findest du unter „Filter & mehr“.' },
  { id: 'search', view: 'search', title: 'Suchen', text: 'Suche nach Wörtern, Tags oder Sammlungen.' },
  { id: 'graph', view: 'graph', title: 'Verbindungen', text: 'Die Übersicht zeigt verknüpfte Notizen.' },
  { id: 'trash', view: 'trash', title: 'Papierkorb', text: 'Hier kannst du gelöschte Notizen wiederherstellen.' },
  { id: 'backup', view: 'settings', title: 'Sicherung', text: 'In den Einstellungen findest du weiter unten die Sicherungen. Lade regelmäßig eine herunter.' },
];
export function Tutorial({ step, offRoute, busy, onMove, onClose }: { step: number; offRoute: boolean; busy: boolean; onMove: (step: number) => void; onClose: () => void }) {
  const current = tutorialSteps[step]!;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  return <section ref={panel} tabIndex={-1} className="tutorial" aria-label="Anleitung">
    <div className="tutorial-copy" aria-live="polite" aria-atomic="true"><span>ANLEITUNG · {step + 1} / {tutorialSteps.length}</span><h2>{current.title}</h2><p>{current.text}</p></div>
    <div className="tutorial-actions">{offRoute && <button type="button" className="button secondary" disabled={busy} onClick={() => onMove(step)}>Schritt anzeigen</button>}<button type="button" className="button secondary" disabled={busy || step === 0} onClick={() => onMove(step - 1)}>Zurück</button><button type="button" className="button" disabled={busy} onClick={() => step === tutorialSteps.length - 1 ? onClose() : onMove(step + 1)}>{step === tutorialSteps.length - 1 ? 'Fertig' : 'Weiter'}</button><button type="button" className="text-button" disabled={busy} onClick={onClose}>Beenden</button></div>
  </section>;
}
