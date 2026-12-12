import { addDays, dayKey } from '@tapago/core';

/** "hoje", "ontem" ou "23/11". */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'hoje';
  if (day === addDays(today, -1)) return 'ontem';
  return `${day.slice(8)}/${day.slice(5, 7)}`;
}

/**
 * "hoje 14:05", "ontem 09:30" ou "23/11 18:00", no fuso do usuário. O dia é o em que o lançamento
 * conta: com o dia começando às 3h, a 1h da manhã ainda é "hoje" (R19).
 */
export function whenLabel(
  at: Date,
  today: string,
  timeZone: string,
  day: string = dayKey(at, timeZone),
): string {
  const time = at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone });
  return `${dayLabel(day, today)} ${time}`;
}
