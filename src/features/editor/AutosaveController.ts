export interface Draft { title: string; content: object; plainText: string; }
export type SaveState = 'saved' | 'pending' | 'saving' | 'failed';
export class AutosaveController {
  private draft: Draft;
  private sequence = 0;
  private savedSequence = 0;
  private active: Promise<boolean> | null = null;
  private delay: ReturnType<typeof setTimeout> | undefined;
  private maximum: ReturnType<typeof setTimeout> | undefined;
  private blocked = false;
  private currentState: SaveState = 'saved';
  constructor(initial: Draft, private revision: number, private readonly write: (revision: number, draft: Draft) => Promise<number>, private readonly onState: (state: SaveState, error?: unknown) => void, private readonly delayMs = 600, private readonly maxMs = 5000) { this.draft = initial; }
  get currentRevision(): number { return this.revision; }
  get dirty(): boolean { return this.sequence !== this.savedSequence; }
  get state(): SaveState { return this.currentState; }
  get currentDraft(): Draft { return this.draft; }
  private report(state: SaveState, error?: unknown) { this.currentState = state; this.onState(state, error); }
  change(draft: Draft): void {
    this.draft = draft;
    this.sequence++;
    if (this.blocked) return;
    this.report('pending');
    clearTimeout(this.delay);
    this.delay = setTimeout(() => { void this.flush(); }, this.delayMs);
    if (!this.maximum) this.maximum = setTimeout(() => { void this.flush(); }, this.maxMs);
  }
  async flush(): Promise<boolean> {
    clearTimeout(this.delay); this.delay = undefined;
    clearTimeout(this.maximum); this.maximum = undefined;
    if (this.active) return this.active;
    if (this.blocked) return false;
    this.active = this.writePending();
    try { return await this.active; } finally { this.active = null; }
  }
  private async writePending(): Promise<boolean> {
    while (this.dirty) {
      const sequence = this.sequence;
      const draft = this.draft;
      this.report('saving');
      try {
        this.revision = await this.write(this.revision, draft);
        this.savedSequence = sequence;
      } catch (error) {
        this.blocked = true;
        this.report('failed', error);
        return false;
      }
    }
    this.report('saved');
    return true;
  }
  async retry(): Promise<boolean> { this.blocked = false; return this.flush(); }
  /** Ignore out-of-order observations and never replace an unsaved local draft. */
  acceptRemote(revision: number, draft: Draft): boolean {
    if (revision <= this.revision || this.dirty || this.active) return false;
    this.revision = revision; this.draft = draft; return true;
  }
  dispose(): void { clearTimeout(this.delay); clearTimeout(this.maximum); }
}
