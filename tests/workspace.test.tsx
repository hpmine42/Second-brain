// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../src/app/App';
import userEvent from '@testing-library/user-event';
import { database, notes } from '../src/database';
import { localDate } from '../src/database/notes';

beforeEach(async () => {
  // jsdom has no layout engine; ProseMirror asks for caret rectangles while typing.
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} } as unknown as DOMRectList);
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
  await database.delete(); await database.open();
});
afterEach(async () => { cleanup(); await database.delete(); });
describe('workspace', () => {
  it('creates, saves, reopens, trashes and restores a note', async () => {
    const ui = render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create note' }));
    const title = await screen.findByRole('textbox', { name: 'Note title' });
    fireEvent.change(title, { target: { value: 'A useful thought' } });
    fireEvent.blur(title);
    await waitFor(async () => { expect((await notes.list())[0]?.title).toBe('A useful thought'); });
    ui.unmount();
    render(<App />);
    const list = await screen.findByRole('region', { name: 'All notes' });
    fireEvent.click(await within(list).findByRole('button', { name: /A useful thought/ }));
    expect((await screen.findByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('A useful thought');
    fireEvent.click(screen.getByRole('button', { name: 'Move note to trash' }));
    await waitFor(async () => { expect(await notes.list()).toHaveLength(0); });
    const desktopNav = screen.getByRole('navigation', { name: 'Main navigation' });
    fireEvent.click(within(desktopNav).getByRole('button', { name: 'Trash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));
    await waitFor(async () => { expect(await notes.list()).toHaveLength(1); });
  });
  it('saves typed editor body text', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Create note' }));
    const body = await screen.findByRole('textbox', { name: 'Note body' });
    body.focus();
    await user.keyboard('A small idea');
    fireEvent.blur(body);
    await waitFor(async () => {
      const first = (await notes.list())[0];
      expect(first).toBeDefined();
      expect((await notes.get(first!.id))?.body.plainText).toBe('A small idea');
    });
  });
  it('requires confirmation before permanently deleting a trashed note', async () => {
    const note = await notes.create('A discarded note');
    await notes.trash(note.id, note.rev);
    render(<App />);
    const desktopNav = screen.getByRole('navigation', { name: 'Main navigation' });
    fireEvent.click(within(desktopNav).getByRole('button', { name: 'Trash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete permanently' }));
    const dialog = await screen.findByRole('dialog');
    expect(await notes.get(note.id)).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete note' }));
    await waitFor(async () => { expect(await notes.get(note.id)).toBeUndefined(); });
  });
  it('opens the same daily note on repeated requests', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Today' }));
    const title = await screen.findByRole('textbox', { name: 'Note title' });
    expect((title as HTMLInputElement).value).toBe(localDate(new Date()));
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(async () => expect((await notes.list()).filter(note => note.kind === 'daily')).toHaveLength(1));
  });

});
