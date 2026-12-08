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
    expect((await screen.findByRole('status')).textContent).toContain('Zeige 1–60 von 61');
    const list = screen.getByRole('list');
    expect(within(list).getByText('(andere Seite)', { exact: false })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Nächste Seite' }));
    expect(screen.getByRole('status').textContent).toContain('Zeige 61–61 von 61');
    await notes.trash(created[60]!.id, created[60]!.rev);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Zeige 1–60 von 60'));
    expect(screen.queryByRole('button', { name: 'Nächste Seite' })).toBeNull();
    expect(screen.getByText('Nicht verfügbare Notiz')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Nach Titel oder Auszug filtern' }), { target: { value: 'graph note 0' } });
    expect(screen.getByRole('status').textContent).toContain('Zeige 1–1 von 1');
    fireEvent.click(screen.getByRole('button', { name: 'Graph note 0' }));
    expect(open).toHaveBeenCalledWith(created[0]!.id);
  });
});
