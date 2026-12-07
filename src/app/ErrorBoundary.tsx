import { Component, type ReactNode } from 'react';
interface State { failed: boolean; }
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }
  override render() {
    if (this.state.failed) return <main className="fatal-error" role="alert"><h1>We couldn’t open your library.</h1><p>Check that your browser allows local storage and has available space. Your notes may still be stored in this browser.</p><p>Reload to try again. Do not clear site data if you want to keep your notes.</p><button className="button" onClick={() => window.location.reload()}>Reload</button></main>;
    return this.props.children;
  }
}
