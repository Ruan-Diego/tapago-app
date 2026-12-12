import { describe, expect, it } from 'vitest';

import type { Activity } from './ledger';
import {
  defaultReminderTimes,
  habitReminders,
  parseTimeOfDay,
  resizeReminderTimes,
} from './reminders';

describe('horários', () => {
  it('lê o que se digita', () => {
    for (const text of ['8:30', '08:30', '8h30', '0830', ' 8:30 ']) {
      expect(parseTimeOfDay(text), text).toBe('08:30');
    }
    expect(parseTimeOfDay('8')).toBe('08:00');
    expect(parseTimeOfDay('21h')).toBe('21:00');
    for (const text of ['', 'x', '24:00', '8:60', '8:3']) {
      expect(parseTimeOfDay(text), text).toBeNull();
    }
  });

  it('sugere um por vez, espalhados e diferentes', () => {
    expect(defaultReminderTimes(1)).toEqual(['09:00']);
    expect(defaultReminderTimes(3)).toEqual(['08:00', '14:30', '21:00']);
    expect(new Set(defaultReminderTimes(20)).size).toBe(20);
  });

  it('acompanha a meta sem perder o que o usuário escolheu', () => {
    expect(resizeReminderTimes([], 2)).toEqual(defaultReminderTimes(2));
    expect(resizeReminderTimes(defaultReminderTimes(2), 3)).toEqual(defaultReminderTimes(3));
    const chosen = resizeReminderTimes(['07:15', '21:00'], 3);
    expect(chosen).toHaveLength(3);
    expect(chosen.slice(0, 2)).toEqual(['07:15', '21:00']);
    expect(new Set(chosen).size).toBe(3);
    expect(resizeReminderTimes(['07:15', '21:00'], 1)).toEqual(['07:15', '21:00']);
  });
});

describe('o que agendar (HAB-04)', () => {
  // O horário do lembrete é o do aparelho, então o teste usa o fuso dele.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const now = new Date(2026, 11, 12, 10, 0);
  const activity = {
    id: 'a1',
    name: 'Dentes',
    kind: 'positive' as const,
    archived: false,
    habit: { target: 2, bonus: 500, reminders: ['12:00', '20:00'] },
  };
  const plan = (
    change: Partial<Pick<Activity, 'kind' | 'archived' | 'habit'>> = {},
    counts = {},
    dayStartHour = 0,
  ) =>
    habitReminders({
      activities: [{ ...activity, ...change }],
      counts,
      now,
      timeZone,
      dayStartHour,
    });

  it('agenda um aviso diário por horário', () => {
    expect(plan()).toEqual([
      {
        id: 'tapago-habit:a1:12:00',
        title: 'Hora de: Dentes',
        body: '1 de 2 no dia. Fez? Registre.',
        trigger: { type: 'daily', hour: 12, minute: 0 },
      },
      expect.objectContaining({ trigger: { type: 'daily', hour: 20, minute: 0 } }),
    ]);
  });

  it('não agenda arquivada, sem hábito ou sem lembretes', () => {
    expect(plan({ archived: true })).toEqual([]);
    expect(plan({ habit: undefined })).toEqual([]);
    expect(plan({ habit: { target: 2, bonus: 500 } })).toEqual([]);
  });

  it('pula hoje o da vez que já foi feita', () => {
    const reminders = plan({}, { a1: 1 });
    const dated = reminders.filter(({ trigger }) => trigger.type === 'date');
    expect(dated).toHaveLength(7);
    expect(dated[0]?.trigger).toEqual({ type: 'date', date: new Date(2026, 11, 13, 12, 0) });
    expect(new Set(reminders.map(({ id }) => id)).size).toBe(8);
    // O da segunda vez continua valendo hoje.
    expect(reminders.at(-1)?.trigger).toEqual({ type: 'daily', hour: 20, minute: 0 });
  });

  it('o que já passou hoje só volta amanhã, feito ou não', () => {
    const early = { habit: { target: 1, bonus: 500, reminders: ['08:00'] } };
    expect(plan(early, { a1: 1 })).toMatchObject([{ trigger: { type: 'daily' } }]);
  });

  it('o de madrugada é o último do dia que começa mais tarde (R19)', () => {
    const night = { habit: { target: 2, bonus: 500, reminders: ['01:00', '20:00'] } };
    expect(plan(night, {}, 3).map(({ body }) => body.slice(0, 1))).toEqual(['1', '2']);
    expect(plan(night, {}, 3)[1]?.trigger).toEqual({ type: 'daily', hour: 1, minute: 0 });
    expect(plan(night, {}, 0)[0]?.trigger).toEqual({ type: 'daily', hour: 1, minute: 0 });
  });
});
