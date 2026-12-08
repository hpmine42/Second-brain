// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
const mock = vi.hoisted(() => ({ update: vi.fn(async () => {}), ready: true }));
vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: () => ({ offlineReady: [false, vi.fn()], needRefresh: [mock.ready, vi.fn()], updateServiceWorker: mock.update }) }));
import { PwaStatus } from '../src/features/pwa/PwaStatus';
afterEach(() => { cleanup(); mock.update.mockClear(); });
describe('PWA update prompt', () => {
  it('waits for the editor to flush before requesting a reload', async () => {
    let finish!: (value: boolean) => void;
    const prepareReload = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
    render(<PwaStatus prepareReload={prepareReload} cancelReload={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und neu laden' }));
    expect(prepareReload).toHaveBeenCalledOnce();
    expect(mock.update).not.toHaveBeenCalled();
    finish(true);
    await waitFor(() => expect(mock.update).toHaveBeenCalledWith(true));
  });
  it('does not update when flushing fails', async () => {
    render(<PwaStatus prepareReload={async () => false} cancelReload={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und neu laden' }));
    await waitFor(() => expect(screen.getByText('Ein Update ist verfügbar.')).toBeTruthy());
    expect(mock.update).not.toHaveBeenCalled();
  });
});
