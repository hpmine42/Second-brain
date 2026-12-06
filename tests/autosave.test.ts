import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutosaveController, type Draft } from '../src/features/editor/AutosaveController';
const draft = (title: string): Draft => ({ title, content: { type: 'doc' }, plainText: title });
afterEach(() => { vi.useRealTimers(); });
describe('autosave queue', () => {
  it('debounces and saves the latest draft', async () => {
    vi.useFakeTimers();
    const write = vi.fn(async (rev: number) => rev + 1);
    const controller = new AutosaveController(draft('initial'), 1, write, () => {});
    controller.change(draft('a')); controller.change(draft('b'));
    await vi.advanceTimersByTimeAsync(600);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(1, draft('b'));
    expect(controller.dirty).toBe(false);
  });
  it('serializes writes and preserves newer edits during an in-flight save', async () => {
    let resolve!: (revision: number) => void;
    const write = vi.fn().mockImplementationOnce(() => new Promise<number>(r => { resolve = r; })).mockResolvedValueOnce(3);
    const controller = new AutosaveController(draft('initial'), 1, write, () => {});
    controller.change(draft('one'));
    const flushing = controller.flush();
    controller.change(draft('two'));
    resolve(2);
    expect(await flushing).toBe(true);
    expect(write).toHaveBeenNthCalledWith(2, 2, draft('two'));
    expect(controller.dirty).toBe(false); controller.dispose();
  });
  it('keeps a failed draft and retries rather than swallowing errors', async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error('disk full')).mockResolvedValueOnce(2);
    const controller = new AutosaveController(draft('initial'), 1, write, () => {});
    controller.change(draft('important'));
    expect(await controller.flush()).toBe(false);
    expect(controller.dirty).toBe(true);
    expect(controller.currentDraft.title).toBe('important');
    expect(await controller.retry()).toBe(true);
    expect(controller.dirty).toBe(false);
  });
  it('never replaces a saved draft with a stale or equal remote revision', async () => {
    const write = vi.fn(async (rev: number) => rev + 1);
    const controller = new AutosaveController(draft('initial'), 1, write, () => {});
    controller.change(draft('saved'));
    expect(await controller.flush()).toBe(true);
    expect(controller.currentRevision).toBe(2);
    expect(controller.acceptRemote(1, draft('old observation'))).toBe(false);
    expect(controller.acceptRemote(2, draft('same revision'))).toBe(false);
    expect(controller.currentDraft.title).toBe('saved');
    expect(controller.currentRevision).toBe(2);
    expect(controller.acceptRemote(3, draft('new remote'))).toBe(true);
    expect(controller.currentDraft.title).toBe('new remote');
    controller.dispose();
  });
  it('saves during continuous typing at max wait', async () => {
    vi.useFakeTimers();
    const write = vi.fn(async (rev: number) => rev + 1);
    const controller = new AutosaveController(draft('initial'), 1, write, () => {}, 600, 2000);
    for (let i = 0; i < 4; i++) { controller.change(draft(String(i))); await vi.advanceTimersByTimeAsync(500); }
    expect(write).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});
