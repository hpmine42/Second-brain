import { describe, expect, it } from 'vitest';
import { backupReminderDue, REMINDER_INTERVAL } from '../src/features/backup/BackupReminder';
describe('backup reminder', () => {
  it('reminds only when notes exist and the last started download is old or uncertain', () => {
    const now = 10 * REMINDER_INTERVAL;
    expect(backupReminderDue(0, null, now)).toBe(false);
    expect(backupReminderDue(1, null, now)).toBe(true);
    expect(backupReminderDue(1, now - REMINDER_INTERVAL + 1, now)).toBe(false);
    expect(backupReminderDue(1, now - REMINDER_INTERVAL, now)).toBe(true);
    expect(backupReminderDue(1, now + 1, now)).toBe(true);
    expect(backupReminderDue(1, NaN, now)).toBe(true);
    expect(backupReminderDue(1, -1, now)).toBe(true);
  });
});
