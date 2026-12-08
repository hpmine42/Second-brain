// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { database, notes } from '../src/database';
import { SearchPage } from '../src/features/search/SearchPage';
import type { SearchMessage, SearchReply } from '../src/features/search/search.worker';

class FakeWorker {
  messages: SearchMessage[] = [];
  onmessage: ((event: MessageEvent<SearchReply>) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(message: SearchMessage) { this.messages.push(message); }
  terminate() { /* No background process in this test. */ }
  reply(data: SearchReply) { this.onmessage?.({ data } as MessageEvent<SearchReply>); }
}
let worker: FakeWorker;
beforeEach(async () => {
  await database.delete(); await database.open();
  worker = new FakeWorker();
  vi.stubGlobal('Worker', vi.fn(function () { return worker; }));
});
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); await database.delete(); });
describe('search indexing progress', () => {
  it('waits for the latest worker query after all reads before declaring indexing complete', async () => {
    await notes.create('Test note');
    render(<SearchPage onOpen={() => {}}/>);
    await waitFor(() => expect(worker.messages.some(message => message.type === 'upsert-batch')).toBe(true));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('1 of 1'));
    await waitFor(() => expect(worker.messages.filter(message => message.type === 'query').length).toBeGreaterThanOrEqual(2));
    const previous = worker.messages.filter(message => message.type === 'query').at(-1)!;
    if (previous.type !== 'query') throw new Error('Expected query');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'Test' } });
    const latest = worker.messages.at(-1)!;
    if (latest.type !== 'query') throw new Error('Expected query');
    act(() => worker.reply({ request: previous.request, hits: [] }));
    expect(screen.getByRole('status').textContent).toContain('Preparing search');
    act(() => worker.reply({ request: latest.request, hits: [] }));
    expect(screen.getByRole('status').textContent).toBe('0 results');
  });
  it('warns when a body cannot be read and does not erase the warning on typing', async () => {
    const note = await notes.create('Damaged');
    await database.noteBodies.delete(note.id);
    render(<SearchPage onOpen={() => {}}/>);
    expect((await screen.findByRole('alert')).textContent).toContain('could not be read');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'Damaged' } });
    expect(screen.getByRole('alert').textContent).toContain('could not be read');
    expect(screen.getByRole('status').textContent).toBe('Search may be incomplete');
    expect(screen.queryByText('No notes found.')).toBeNull();
  });
});
