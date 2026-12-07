import { BrainDatabase } from './schema';
import { NotesRepository } from './notes';
import { PreferencesRepository } from './preferences';
export const database = new BrainDatabase();
export const notes = new NotesRepository(database);
export const preferences = new PreferencesRepository(database);
