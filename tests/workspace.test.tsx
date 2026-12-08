// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../src/app/App';
import userEvent from '@testing-library/user-event';
import { database, notes } from '../src/database';
import { localDate } from '../src/database/notes';
import { AttachmentRepository } from '../src/database/attachments';
import { BackupRepository } from '../src/database/backup';

beforeEach(async () => {
  // jsdom has no layout engine; ProseMirror asks for caret rectangles while typing.
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} } as unknown as DOMRectList);
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
  sessionStorage.clear();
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

  it('previews a snapshot, confirms restore, and preserves the current note in history', async () => {
    const original = await notes.create('First title');
    await notes.save(original.id, original.rev, 'Current title', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Current content' }] }] }, 'Current content');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Current title/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Note history' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog).findByRole('button', { name: /First title/ }));
    expect((await notes.get(original.id))?.note.title).toBe('Current title');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore this version' }));
    expect((await notes.get(original.id))?.note.title).toBe('Current title');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm restore' }));
    await waitFor(() => expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('First title'));
    expect((await notes.listVersions(original.id)).some(version => version.title === 'Current title')).toBe(true);
  });

  it('does not restore over another tab’s change while history is open', async () => {
    const original = await notes.create('Earlier');
    const current = await notes.save(original.id, original.rev, 'Current', { type: 'doc', content: [{ type: 'paragraph' }] }, '');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Current/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Note history' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog).findByRole('button', { name: /Earlier/ }));
    await notes.save(original.id, current.rev, 'Other tab wins', { type: 'doc', content: [{ type: 'paragraph' }] }, '');
    await waitFor(() => expect((document.querySelector('input[aria-label="Note title"]') as HTMLInputElement).value).toBe('Other tab wins'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore this version' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm restore' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('changed in another window');
    expect((await notes.get(original.id))?.note.title).toBe('Other tab wins');
  });

  it('offers a non-destructive regular-note recovery when daily dates conflict', async () => {
    const daily = await notes.getOrCreateDaily('2026-12-06');
    await notes.trash(daily.id, daily.rev);
    await notes.getOrCreateDaily('2026-12-06');
    render(<App />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Trash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore as regular note' }));
    await waitFor(async () => expect((await notes.get(daily.id))?.note.kind).toBe('note'));
    expect(await notes.list()).toHaveLength(2);
  });

  it('stars and filters saved notes without hiding other notes permanently', async () => {
    await notes.create('Ordinary');
    await notes.create('Special');
    render(<App />);
    const list = await screen.findByRole('region', { name: 'All notes' });
    fireEvent.click(await within(list).findByRole('button', { name: /Special/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add to favorites' }));
    await screen.findByRole('button', { name: 'Remove from favorites' });
    fireEvent.click(within(list).getByRole('button', { name: 'Show favorites' }));
    expect(within(list).getByRole('button', { name: /Special/ })).toBeTruthy();
    expect(within(list).queryByRole('button', { name: /Ordinary/ })).toBeNull();
    fireEvent.click(within(list).getByRole('button', { name: 'Showing favorites' }));
    expect(within(list).getByRole('button', { name: /Ordinary/ })).toBeTruthy();
  });

  it('captures a note and requires confirmation to discard typed text', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Quick capture' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Title (optional)'), { target: { value: 'Captured title' } });
    fireEvent.change(within(dialog).getByLabelText('Text'), { target: { value: 'First line\nSecond line' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('Discard this unsaved capture');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep writing' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save note' }));
    await waitFor(async () => {
      const note = (await notes.list())[0]!;
      expect(note.title).toBe('Captured title');
      expect((await notes.get(note.id))?.body.plainText).toBe('First line\nSecond line');
    });
  });
  it('retains capture text after a storage failure', async () => {
    const failure = vi.spyOn(notes, 'createFromDraft').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Quick capture' }));
      const dialog = await screen.findByRole('dialog');
      const text = within(dialog).getByLabelText('Text') as HTMLTextAreaElement;
      fireEvent.change(text, { target: { value: 'Keep this draft' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save note' }));
      expect((await within(dialog).findByRole('alert')).textContent).toContain('Your text is still here');
      expect(text.value).toBe('Keep this draft');
    } finally { failure.mockRestore(); }
  });

  it('opens a specific daily date repeatedly without creating duplicates', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose date' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2024-02-29' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open daily note' }));
    await waitFor(() => expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('2024-02-29'));
    fireEvent.click(screen.getByRole('button', { name: 'Choose date' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2024-02-29' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open daily note' }));
    await waitFor(async () => expect((await notes.list()).filter(note => note.dailyDate === '2024-02-29')).toHaveLength(1));
  });
  it('keeps the daily picker open when no valid date is provided', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose date' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open daily note' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('valid date');
    expect(await notes.list()).toHaveLength(0);
  });

  it('retains the chosen date when opening fails', async () => {
    const failure = vi.spyOn(notes, 'getOrCreateDaily').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Choose date' }));
      const dialog = await screen.findByRole('dialog');
      const input = within(dialog).getByLabelText('Date') as HTMLInputElement;
      fireEvent.change(input, { target: { value: '2024-02-29' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Open daily note' }));
      expect((await within(dialog).findByRole('alert')).textContent).toContain('Could not open');
      expect(input.value).toBe('2024-02-29');
    } finally { failure.mockRestore(); }
  });

  it('locks the old editor while a new note is being created', async () => {
    const original = await notes.create('Old note');
    let unblock!: () => void;
    let announce!: () => void;
    const blocked = new Promise<void>(resolve => { unblock = resolve; });
    const started = new Promise<void>(resolve => { announce = resolve; });
    const createOriginal = notes.create.bind(notes);
    const spy = vi.spyOn(notes, 'create').mockImplementation(async () => { announce(); await blocked; return createOriginal(); });
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Old note/ }));
      const title = await screen.findByRole('textbox', { name: 'Note title' });
      fireEvent.change(title, { target: { value: 'Pending old edit' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
      await started;
      expect(document.querySelector('.workspace')?.hasAttribute('inert')).toBe(true);
      expect((await notes.get(original.id))?.note.title).toBe('Pending old edit');
      unblock();
      await waitFor(() => expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe(''));
      expect((await notes.list())).toHaveLength(2);
    } finally { unblock(); spy.mockRestore(); }
  });

  it('unlocks the editor and retains the saved draft if new-note creation fails', async () => {
    const original = await notes.create('Before');
    const spy = vi.spyOn(notes, 'create').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Before/ }));
      const title = await screen.findByRole('textbox', { name: 'Note title' });
      fireEvent.change(title, { target: { value: 'Saved before error' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Could not create a note');
      expect(document.querySelector('.workspace')?.hasAttribute('inert')).toBe(false);
      expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('Saved before error');
      expect((await notes.get(original.id))?.note.title).toBe('Saved before error');
    } finally { spy.mockRestore(); }
  });

  it('reports a failed pin change without losing the open draft', async () => {
    const note = await notes.create('Pin failure');
    const failure = vi.spyOn(notes, 'togglePinned').mockRejectedValueOnce(new Error('storage error'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Pin failure/ }));
      const title = await screen.findByRole('textbox', { name: 'Note title' });
      fireEvent.change(title, { target: { value: 'Important draft' } });
      fireEvent.click(screen.getByRole('button', { name: 'Pin note' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Could not update this pin');
      expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('Important draft');
      expect((await notes.get(note.id))?.note.pinned).not.toBe(true);
    } finally { failure.mockRestore(); }
  });

  it('adds, filters and removes tags while retaining failures', async () => {
    const note = await notes.create('Tagged idea');
    await notes.create('Another idea');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Tagged idea/ }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Tag name' }), { target: { value: 'Research' } });
    const failure = vi.spyOn(notes, 'addTag').mockRejectedValueOnce(new Error('quota'));
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not add the tag');
    expect((screen.getByRole('textbox', { name: 'Tag name' }) as HTMLInputElement).value).toBe('Research');
    failure.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    await screen.findByRole('button', { name: 'Remove tag Research' });
    await waitFor(async () => expect((await notes.get(note.id))?.note.tags).toEqual(['Research']));
    const filter = screen.getByRole('combobox', { name: 'Tag' });
    await waitFor(() => expect(within(filter).getByRole('option', { name: 'Research' })).toBeDefined());
    fireEvent.change(filter, { target: { value: 'research' } });
    expect(screen.queryByRole('button', { name: /Another idea/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag Research' }));
    await screen.findByText('No notes with this tag');
    fireEvent.change(filter, { target: { value: '' } });
    expect(await screen.findByRole('button', { name: /Another idea/ })).toBeDefined();
  });

  it('never renders the previous active list as trash while the trash query is pending', async () => {
    await notes.create('Not in trash');
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const original = notes.listTrash.bind(notes);
    const spy = vi.spyOn(notes, 'listTrash').mockImplementation(async () => { await blocked; return original(); });
    try {
      render(<App />);
      expect(await screen.findByRole('button', { name: /Not in trash/ })).toBeDefined();
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Trash' }));
      expect(await screen.findByText('Opening your library…')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
      release();
      await screen.findByText('Nothing in the trash');
    } finally { release(); spy.mockRestore(); }
  });

  it('retains a Markdown preview if creating the imported note fails', async () => {
    const existing = await notes.create('Already here');
    const failure = vi.spyOn(notes, 'createFromDraft').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Import Markdown' }));
      const dialog = await screen.findByRole('dialog', { name: 'Import Markdown' });
      const file = new File(['# Imported\n\nHello'], 'idea.md', { type: 'text/markdown' });
      Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode('# Imported\n\nHello').buffer });
      fireEvent.change(within(dialog).getByLabelText('Choose a file'), { target: { files: [file] } });
      expect(await within(dialog).findByText('Preview: idea')).toBeDefined();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Import as new note' }));
      expect((await within(dialog).findByRole('alert')).textContent).toContain('preview and original file remain unchanged');
      expect(within(dialog).getByText('Preview: idea')).toBeDefined();
      expect((await notes.list()).map(item => item.id)).toEqual([existing.id]);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Import as new note' }));
      expect((await screen.findByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('idea');
      expect(await notes.list()).toHaveLength(2);
    } finally { failure.mockRestore(); }
  });

  it('shows captured notes in the inbox and processing does not delete the note', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Quick capture' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Title (optional)'), { target: { value: 'Inbox thought' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save note' }));
    const processed = await screen.findByRole('button', { name: 'Mark as processed' });
    await waitFor(async () => expect((await notes.list())[0]?.inbox).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Show inbox' }));
    expect(await screen.findByRole('button', { name: /Inbox thought/ })).toBeDefined();
    fireEvent.click(processed);
    await screen.findByText('Nothing in your inbox');
    expect((await notes.list())[0]?.title).toBe('Inbox thought');
    expect((await notes.list())[0]?.inbox).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Showing inbox' }));
    expect(await screen.findByRole('button', { name: /Inbox thought/ })).toBeDefined();
  });

  it('keeps a draft when changing inbox status fails', async () => {
    const note = await notes.create('Draft in progress');
    const failure = vi.spyOn(notes, 'setInbox').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Draft in progress/ }));
      const title = await screen.findByRole('textbox', { name: 'Note title' });
      fireEvent.change(title, { target: { value: 'Important draft' } });
      fireEvent.click(screen.getByRole('button', { name: 'Move to inbox' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Could not change inbox status');
      expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('Important draft');
      expect((await notes.get(note.id))?.note.inbox).not.toBe(true);
    } finally { failure.mockRestore(); }
  });

  it('navigates linked notes and backlinks without losing the open draft', async () => {
    const first = await notes.create('Source');
    const target = await notes.create('Destination');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Source/ }));
    const title = await screen.findByRole('textbox', { name: 'Note title' });
    fireEvent.change(title, { target: { value: 'Source edited' } });
    const section = await screen.findByRole('region', { name: 'Linked notes' });
    const select = within(section).getByRole('combobox', { name: 'Link to a note' });
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Destination' })).toBeDefined());
    fireEvent.change(select, { target: { value: target.id } });
    fireEvent.click(within(section).getByRole('button', { name: 'Add link' }));
    await waitFor(async () => expect((await notes.get(first.id))?.note.links).toEqual([target.id]));
    fireEvent.click(await within(section).findByRole('button', { name: 'Destination' }));
    await waitFor(() => expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('Destination'));
    expect((await notes.get(first.id))?.note.title).toBe('Source edited');
    const targetSection = await screen.findByRole('region', { name: 'Linked notes' });
    expect(await within(targetSection).findByRole('button', { name: 'Source edited' })).toBeDefined();
  });

  it('reports an attachment storage failure and leaves the note and original file intact', async () => {
    const note = await notes.create('Keep attachment draft');
    const failure = vi.spyOn(AttachmentRepository.prototype, 'add').mockRejectedValueOnce(new Error('quota'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Keep attachment draft/ }));
      const region = await screen.findByRole('region', { name: 'Attachments' });
      const file = new File(['data'], 'important.txt', { type: 'text/plain' });
      Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode('data').buffer });
      fireEvent.change(within(region).getByLabelText('Add a file'), { target: { files: [file] } });
      expect((await within(region).findByRole('alert')).textContent).toContain('original file is unchanged');
      expect((await notes.get(note.id))?.note.title).toBe('Keep attachment draft');
      expect(await database.attachments.count()).toBe(0);
    } finally { failure.mockRestore(); }
  });

  it('organizes and filters notes by collection', async () => {
    const grouped = await notes.create('Grouped');
    await notes.create('Other');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Grouped/ }));
    const section = await screen.findByRole('region', { name: 'Note collection' });
    fireEvent.change(within(section).getByLabelText('New collection name'), { target: { value: 'Projects' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Set collection' }));
    await waitFor(async () => expect((await notes.get(grouped.id))?.note.collection).toBe('Projects'));
    const filter = screen.getByRole('combobox', { name: 'Collection' });
    await waitFor(() => expect(within(filter).getByRole('option', { name: 'Projects' })).toBeDefined());
    fireEvent.change(filter, { target: { value: 'projects' } });
    expect(screen.queryByRole('button', { name: /Other/ })).toBeNull();
    fireEvent.click(within(section).getByRole('button', { name: 'Remove from collection' }));
    await screen.findByText('No notes in this collection');
    fireEvent.change(filter, { target: { value: '' } });
    expect(await screen.findByRole('button', { name: /Other/ })).toBeDefined();
  });

  it('offers a backup reminder and saves the open draft before opening backup settings', async () => {
    const original = await notes.create('Initial reminder note');
    render(<App />);
    const reminder = await screen.findByRole('complementary', { name: 'Backup reminder' });
    fireEvent.click(await screen.findByRole('button', { name: /Initial reminder note/ }));
    const title = await screen.findByRole('textbox', { name: 'Note title' });
    fireEvent.change(title, { target: { value: 'Saved before backup' } });
    fireEvent.click(within(reminder).getByRole('button', { name: 'Open backup settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeDefined();
    expect((await notes.get(original.id))?.note.title).toBe('Saved before backup');
    expect(await screen.findByRole('button', { name: 'Download backup' })).toBeDefined();
  });
  it('updates reminder across tabs when a download starts and can dismiss for this view', async () => {
    await notes.create('Reminder');
    render(<App />);
    const reminder = await screen.findByRole('complementary', { name: 'Backup reminder' });
    await database.meta.put({ key: 'lastExportStarted', value: Date.now() });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Backup reminder' })).toBeNull());
    await database.meta.put({ key: 'lastExportStarted', value: 0 });
    const again = await screen.findByRole('complementary', { name: 'Backup reminder' });
    expect(reminder).not.toBe(again);
    fireEvent.click(within(again).getByRole('button', { name: 'Dismiss for now' }));
    expect(screen.queryByRole('complementary', { name: 'Backup reminder' })).toBeNull();
  });

  it('keeps tags intact and the confirmation open when a bulk rename fails', async () => {
    const note = await notes.create('Safe tag');
    await notes.addTag(note.id, 'Old');
    const failure = vi.spyOn(notes, 'renameTag').mockRejectedValueOnce(new Error('storage failed'));
    try {
      render(<App />);
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Settings' }));
      const manager = await screen.findByRole('region', { name: 'Manage tags' });
      const select = await within(manager).findByLabelText('Tag to rename');
      fireEvent.change(select, { target: { value: 'old' } });
      fireEvent.change(within(manager).getByLabelText('New tag name'), { target: { value: 'New' } });
      fireEvent.click(within(manager).getByRole('button', { name: 'Rename tag…' }));
      const dialog = await screen.findByRole('dialog', { name: 'Rename this tag?' });
      expect(dialog.textContent).toContain('“Old” to “New”');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rename tag' }));
      expect(await within(dialog).findByRole('alert')).toBeDefined();
      expect((await notes.get(note.id))?.note.tags).toEqual(['Old']);
    } finally { failure.mockRestore(); }
  });

  it('keeps collections unchanged and the confirmation open if rename fails', async () => {
    const note = await notes.create('Safe collection');
    await notes.setCollection(note.id, 'Before');
    const failure = vi.spyOn(notes, 'renameCollection').mockRejectedValueOnce(new Error('storage failed'));
    try {
      render(<App />);
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: 'Settings' }));
      const manager = await screen.findByRole('region', { name: 'Manage collections' });
      const select = await within(manager).findByLabelText('Collection to rename');
      fireEvent.change(select, { target: { value: 'before' } });
      fireEvent.change(within(manager).getByLabelText('New collection name'), { target: { value: 'After' } });
      fireEvent.click(within(manager).getByRole('button', { name: 'Rename collection…' }));
      const dialog = await screen.findByRole('dialog', { name: 'Rename this collection?' });
      expect(dialog.textContent).toContain('“Before” to “After”');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rename collection' }));
      expect(await within(dialog).findByRole('alert')).toBeDefined();
      expect((await notes.get(note.id))?.note.collection).toBe('Before');
    } finally { failure.mockRestore(); }
  });

  it('retains the saved note when single-note backup preparation fails', async () => {
    const note = await notes.create('Backup error');
    const failure = vi.spyOn(BackupRepository.prototype, 'exportNote').mockRejectedValueOnce(new Error('Simulated backup read error'));
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /Backup error/ }));
      fireEvent.change(await screen.findByRole('textbox', { name: 'Note title' }), { target: { value: 'Preserved draft' } });
      fireEvent.click(screen.getByRole('button', { name: 'Back up this note' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Simulated backup read error');
      expect((await notes.get(note.id))?.note.title).toBe('Preserved draft');
      expect((screen.getByRole('textbox', { name: 'Note title' }) as HTMLInputElement).value).toBe('Preserved draft');
    } finally { failure.mockRestore(); }
  });

});
