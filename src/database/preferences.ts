import { z } from 'zod';
import { BrainDatabase } from './schema';

const settingsSchema = z.object({ spellcheck: z.boolean().default(true) });
export type Settings = z.infer<typeof settingsSchema>;

/** A small, validated settings repository. Unsupported values fall back safely. */
export class PreferencesRepository {
  constructor(private readonly db: BrainDatabase) {}
  async get(): Promise<Settings> {
    const entry = await this.db.settings.get('preferences');
    const parsed = settingsSchema.safeParse(entry?.value ?? {});
    return parsed.success ? parsed.data : settingsSchema.parse({});
  }
  async set(settings: Settings): Promise<void> {
    const value = settingsSchema.parse(settings);
    await this.db.settings.put({ key: 'preferences', value, updatedAt: Date.now() });
  }
  async initialize(): Promise<string> {
    return this.db.transaction('rw', this.db.meta, async () => {
      const existing = await this.db.meta.get('deviceId');
      if (existing && typeof existing.value === 'string' && existing.value.length > 0) return existing.value;
      const id = crypto.randomUUID();
      await this.db.meta.put({ key: 'deviceId', value: id });
      await this.db.meta.put({ key: 'installedAt', value: Date.now() });
      await this.db.meta.put({ key: 'schemaVersion', value: 3 });
      return id;
    });
  }
}
