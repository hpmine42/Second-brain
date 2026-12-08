// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SettingsPage } from '../src/features/settings/SettingsPage';
import { useState } from 'react';
import type { Theme } from '../src/features/appearance/theme';
function TestPage() { const [theme, setTheme] = useState<Theme>('system'); return <SettingsPage onStartTutorial={() => {}} theme={theme} onTheme={setTheme} settings={{ spellcheck: true }} install={{ available: false, install: async () => {} }} isIOS={false} />; }

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.removeAttribute('data-theme'); });
describe('appearance', () => {
  it('changes and remembers the chosen theme', () => {
    render(<TestPage />);
    fireEvent.change(screen.getByLabelText('Design'), { target: { value: 'dark' } });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('second-brain:theme')).toBe('dark');
  });
});
