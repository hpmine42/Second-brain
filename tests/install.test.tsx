// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useInstallPrompt } from '../src/features/pwa/useInstallPrompt';
function InstallHarness() {
  const install = useInstallPrompt();
  return install.available ? <button onClick={() => void install.install()}>Install</button> : <span>Not offered</span>;
}
afterEach(() => cleanup());
describe('install prompt', () => {
  it('offers the browser install prompt only when supported and consumes it once', async () => {
    render(<InstallHarness/>);
    expect(screen.getByText('Not offered')).toBeTruthy();
    const show = vi.fn(async () => {});
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, { prompt: show, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    fireEvent(window, event);
    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(screen.getByText('Not offered')).toBeTruthy());
    expect(show).toHaveBeenCalledOnce();
  });
});
