import { useState } from 'react';
import { Brand } from '../components/Brand';
import { applyTheme, readTheme, themes, type Theme } from '../features/appearance/theme';

export function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  function changeTheme(value: string) {
    const next = themes.find(option => option === value);
    if (next) { applyTheme(next); setTheme(next); }
  }
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar"><Brand /><div className="sidebar-copy"><span className="eyebrow">A quieter place to think</span><p>A home for the things worth keeping.</p></div><div className="sidebar-foot">PRIVATE BY DESIGN <span>·</span> YOUR SPACE</div></aside>
    <main className="main" id="main-content"><header className="topbar"><span className="topbar-label">YOUR LIBRARY</span><label className="theme-select">Appearance <select value={theme} onChange={event => changeTheme(event.target.value)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></header>
      <section className="welcome"><div className="page-kicker"><span className="status-dot"/> A WORK IN PROGRESS</div><h1>Make room<br/><em>for your mind.</em></h1><p className="lead">A thoughtful home for your notes, ideas, and everything you want to remember.</p><div className="notice"><span className="notice-index">01 / A NOTE</span><div><h2>We’re building your library.</h2><p>This early build cannot save notes yet. Please don’t use it for personal information.</p></div></div></section>
      <footer className="main-foot"><span>SECOND BRAIN</span><span>BUILT FOR YOUR THOUGHTS</span></footer>
    </main></div>;
}
