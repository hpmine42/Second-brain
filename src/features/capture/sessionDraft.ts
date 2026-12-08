/** A best-effort per-tab recovery aid, not durable note storage. */
export const CAPTURE_DRAFT_KEY = 'second-brain:capture-draft-v1';
export interface CaptureDraft { title: string; text: string; }
export type DraftRead = { kind: 'empty' | 'unavailable' | 'invalid' } | { kind: 'draft'; draft: CaptureDraft };
export function readCaptureDraft(): DraftRead {
  let raw: string | null;
  try { raw = sessionStorage.getItem(CAPTURE_DRAFT_KEY); }
  catch { return { kind: 'unavailable' }; }
  if (raw === null) return { kind: 'empty' };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { kind: 'invalid' };
    const object = value as Record<string, unknown>;
    if (Object.keys(object).length !== 2 || typeof object.title !== 'string' || object.title.length > 100_000 || typeof object.text !== 'string' || object.text.length > 5_000_000) return { kind: 'invalid' };
    return { kind: 'draft', draft: { title: object.title, text: object.text } };
  } catch { return { kind: 'invalid' }; }
}
export function writeCaptureDraft(draft: CaptureDraft): void {
  if (!draft.title && !draft.text) sessionStorage.removeItem(CAPTURE_DRAFT_KEY);
  else sessionStorage.setItem(CAPTURE_DRAFT_KEY, JSON.stringify(draft));
}
export function clearCaptureDraft(): void { sessionStorage.removeItem(CAPTURE_DRAFT_KEY); }
