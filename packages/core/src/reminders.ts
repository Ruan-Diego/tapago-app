/**
 * Lembretes dos hábitos diários (HAB-04): um horário para cada vez do dia. São notificações locais
 * do celular; aqui se calcula o que cada aparelho deve agendar.
 */
import { dayKey } from './days';
import type { Activity, Daily } from './ledger';

const DAY_MINUTES = 1440;

/** Janela em que os horários sugeridos são espalhados: das 8h às 21h. */
const FIRST_MINUTE = 8 * 60;
const LAST_MINUTE = 21 * 60;

/**
 * Quantos dias agendar, um a um, para o horário que hoje não precisa mais avisar. Abrir o app
 * refaz a conta e volta ao aviso que se repete sozinho.
 */
const DATED_DAYS = 7;

export const HABIT_REMINDER_PREFIX = 'tapago-habit:';

const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Lê "8", "8h", "8h30", "8:30" ou "0830" e devolve "08:30", ou `null`. */
export function parseTimeOfDay(text: string): string | null {
  const match = /^(\d{1,2})(?:\s*[:hH]\s*(\d{2})?|(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? match[3] ?? 0);
  return hour > 23 || minute > 59 ? null : toTime(hour * 60 + minute);
}

/** Horários sugeridos, espalhados pelo dia e sem repetir. */
export function defaultReminderTimes(count: number): string[] {
  if (count <= 1) return ['09:00'].slice(0, Math.max(0, count));
  const gap = (LAST_MINUTE - FIRST_MINUTE) / (count - 1);
  return Array.from({ length: count }, (_, index) =>
    toTime(Math.round((FIRST_MINUTE + gap * index) / 5) * 5),
  );
}

/**
 * Os horários do formulário depois de mudar a meta do hábito. Enquanto forem os sugeridos, são
 * sugeridos de novo; se o usuário mexeu em algum, todos ficam e só entram os que faltam.
 */
export function resizeReminderTimes(times: readonly string[], count: number): string[] {
  const suggested = defaultReminderTimes(times.length);
  if (times.every((time, index) => time === suggested[index])) return defaultReminderTimes(count);
  const unused = defaultReminderTimes(count).filter((time) => !times.includes(time));
  return [...times, ...unused].slice(0, Math.max(times.length, count));
}

export interface HabitReminder {
  id: string;
  title: string;
  body: string;
  trigger: { type: 'daily'; hour: number; minute: number } | { type: 'date'; date: Date };
}

interface ReminderState {
  activities: readonly Pick<Activity, 'id' | 'name' | 'kind' | 'archived' | 'habit'>[];
  /** Registros de hoje por atividade. */
  counts: Daily['counts'];
  now: Date;
  /** Fuso e início do dia do usuário. Os horários dos lembretes são os do aparelho. */
  timeZone: string;
  dayStartHour: number;
}

/**
 * O que agendar neste aparelho. O lembrete da 2ª vez não toca se o hábito já foi feito 2 vezes
 * hoje: nesse caso, ele é agendado só a partir do próximo dia.
 */
export function habitReminders({
  activities,
  counts,
  now,
  timeZone,
  dayStartHour,
}: ReminderState): HabitReminder[] {
  const today = dayKey(now, timeZone, dayStartHour);
  // Um lembrete de madrugada, antes de o dia virar, é o último do dia.
  const position = (time: string) =>
    (toMinutes(time) - dayStartHour * 60 + DAY_MINUTES) % DAY_MINUTES;

  return activities.flatMap(({ id: activityId, name, kind, archived, habit }) => {
    if (kind !== 'positive' || archived || !habit?.reminders) return [];
    const { target } = habit;
    const times = [...new Set(habit.reminders)].sort((a, b) => position(a) - position(b));
    return times.slice(0, target).flatMap((time, index): HabitReminder[] => {
      const id = `${HABIT_REMINDER_PREFIX}${activityId}:${time}`;
      const content = {
        title: `Hora de: ${name}`,
        body: target > 1 ? `${index + 1} de ${target} no dia. Fez? Registre.` : 'Fez? Registre.',
      };
      const hour = Number(time.slice(0, 2));
      const minute = Number(time.slice(3));
      const next = new Date(now);
      next.setHours(hour, minute, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);

      const doneToday =
        (counts[activityId] ?? 0) > index && dayKey(next, timeZone, dayStartHour) === today;
      if (!doneToday) return [{ id, ...content, trigger: { type: 'daily', hour, minute } }];
      return Array.from({ length: DATED_DAYS }, (_, offset) => {
        const date = new Date(next);
        date.setDate(date.getDate() + offset + 1);
        return { id: `${id}:${date.getTime()}`, ...content, trigger: { type: 'date', date } };
      });
    });
  });
}
