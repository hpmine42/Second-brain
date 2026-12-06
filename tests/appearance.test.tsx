// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/app/App';

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.removeAttribute('data-theme'); });
describe('appearance', () => {
  it('changes and remembers the chosen theme', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Appearance'), { target: { value: 'dark' } });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('second-brain:theme')).toBe('dark');
  });
});
