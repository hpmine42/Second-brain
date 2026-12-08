import { Component, type ReactNode } from 'react';
interface State { failed: boolean; }
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }
  override render() {
    if (this.state.failed) return <main className="fatal-error" role="alert"><h1>Deine Notizen konnten nicht geöffnet werden.</h1><p>Prüfe den Browserspeicher und den freien Platz. Deine Notizen sind möglicherweise noch gespeichert.</p><p>Lade die Seite neu. Lösche keine Websitedaten, wenn du deine Notizen behalten möchtest.</p><button className="button" onClick={() => window.location.reload()}>Neu laden</button></main>;
    return this.props.children;
  }
}
