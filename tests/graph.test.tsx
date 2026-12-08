// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { database, notes } from '../src/database';
import { GraphPage } from '../src/features/links/GraphPage';

beforeEach(async () => { await database.delete(); await database.open(); });
afterEach(async () => { cleanup(); await database.delete(); });
describe('graph navigation', () => {
  it('clamps a stale page after notes are trashed and retains unavailable links', async () => {
    const created = [];
    for (let i = 0; i < 61; i++) {
      const note = await notes.create(`Graph note ${i}`);
      await database.notes.update(note.id, { updatedAt: 1000 - i });
      created.push(note);
    }
    await notes.addLink(created[0]!.id, created[60]!.id);
    const open = vi.fn();
    render(<GraphPage onOpen={open}/>);
    expect((await screen.findByRole('status')).textContent).toContain('Showing 1–60 of 61');
    const list = screen.getByRole('list');
    expect(within(list).getByText('(outside page)', { exact: false })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('status').textContent).toContain('Showing 61–61 of 61');
    await notes.trash(created[60]!.id, created[60]!.rev);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Showing 1–60 of 60'));
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    expect(screen.getByText('Unavailable note')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter by title or excerpt' }), { target: { value: 'graph note 0' } });
    expect(screen.getByRole('status').textContent).toContain('Showing 1–1 of 1');
    fireEvent.click(screen.getByRole('button', { name: 'Graph note 0' }));
    expect(open).toHaveBeenCalledWith(created[0]!.id);
  });
});
