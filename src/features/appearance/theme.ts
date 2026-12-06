export const themes = ['system', 'light', 'dark'] as const;
export type Theme = typeof themes[number];
export const THEME_KEY = 'second-brain:theme';
export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return themes.find(theme => theme === saved) ?? 'system';
  } catch { return 'system'; }
}
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* Appearance still works for this session. */ }
}
