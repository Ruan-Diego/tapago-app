/** Web: sem notificação agendada; o resumo semanal e os lembretes chegam só no Android. */
import type { HabitReminder, UserProfile } from '@tapago/core';

export const REMINDERS_HERE = false;

export type ReminderPrefs = Pick<UserProfile['notif'], 'weekly' | 'daily' | 'dailyHour'>;

export function syncReminders(_prefs: ReminderPrefs): Promise<void> {
  return Promise.resolve();
}

export function syncHabitReminders(_reminders: readonly HabitReminder[]): Promise<void> {
  return Promise.resolve();
}
