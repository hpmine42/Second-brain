// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { database, notes } from '../src/database';
import { QuickCapture } from '../src/features/capture/QuickCapture';
import { CAPTURE_DRAFT_KEY, readCaptureDraft } from '../src/features/capture/sessionDraft';

beforeEach(async () => { sessionStorage.clear(); await database.delete(); await database.open(); });
afterEach(async () => { cleanup(); vi.restoreAllMocks(); sessionStorage.clear(); await database.delete(); });
const props = { prepare: async () => true, onCreated: vi.fn() };
async function open() { fireEvent.click(screen.getByRole('button', { name: 'Schnellerfassung' })); return screen.findByRole('dialog', { name: 'Schnellerfassung' }); }
describe('temporary capture recovery', () => {
  it('restores the tab draft on remount, then clears it after successful save', async () => {
    const view = render(<QuickCapture {...props}/>);
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Titel (optional)'), { target: { value: 'Remember' } });
    fireEvent.change(within(dialog).getByLabelText('Text'), { target: { value: 'A draft\nsecond line' } });
    expect(readCaptureDraft()).toEqual({ kind: 'draft', draft: { title: 'Remember', text: 'A draft\nsecond line' } });
    view.unmount();
    render(<QuickCapture {...props}/>);
    expect(screen.getByText('Ungespeicherter Entwurf in diesem Tab')).toBeDefined();
    const restored = await open();
    expect((within(restored).getByLabelText('Text') as HTMLTextAreaElement).value).toBe('A draft\nsecond line');
    fireEvent.click(within(restored).getByRole('button', { name: 'Notiz speichern' }));
    await waitFor(async () => expect(await notes.list()).toHaveLength(1));
    expect(readCaptureDraft()).toEqual({ kind: 'empty' });
  });
  it('warns on quota failure while keeping text in memory', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    render(<QuickCapture {...props}/>);
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Text'), { target: { value: 'Still here' } });
    expect(within(dialog).getByRole('status').textContent).toContain('nicht verfügbar');
    expect((within(dialog).getByLabelText('Text') as HTMLTextAreaElement).value).toBe('Still here');
    set.mockRestore();
  });
  it('prevents duplicate notes when a saved draft cannot be cleared', async () => {
    render(<QuickCapture {...props}/>);
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Text'), { target: { value: 'Save once' } });
    const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Notiz speichern' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Notiz ist gespeichert');
    expect(await notes.list()).toHaveLength(1);
    expect(within(dialog).queryByRole('button', { name: 'Notiz speichern' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entwurf erneut löschen' }));
    expect(await notes.list()).toHaveLength(1);
    remove.mockRestore();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entwurf erneut löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(readCaptureDraft()).toEqual({ kind: 'empty' });
    expect(await notes.list()).toHaveLength(1);
  });
  it('never overwrites an unreadable stored draft without explicit confirmation', async () => {
    sessionStorage.setItem(CAPTURE_DRAFT_KEY, '{broken');
    render(<QuickCapture {...props}/>);
    const dialog = await open();
    expect(within(dialog).getByRole('alert').textContent).toContain('nicht lesbar');
    expect(within(dialog).queryByLabelText('Text')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unlesbaren Entwurf verwerfen…' }));
    expect(sessionStorage.getItem(CAPTURE_DRAFT_KEY)).toBe('{broken');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unlesbaren Entwurf verwerfen' }));
    expect(within(dialog).getByLabelText('Text')).toBeDefined();
    expect(readCaptureDraft()).toEqual({ kind: 'empty' });
  });
});

it('does not overwrite a draft if reading storage is initially blocked', async () => {
  sessionStorage.setItem(CAPTURE_DRAFT_KEY, JSON.stringify({ title: 'Existing', text: 'Keep me' }));
  const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  render(<QuickCapture {...props}/>);
  const dialog = await open();
  expect(within(dialog).queryByLabelText('Text')).toBeNull();
  get.mockRestore();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Entwurf erneut lesen' }));
  expect((within(dialog).getByLabelText('Text') as HTMLTextAreaElement).value).toBe('Keep me');
});
