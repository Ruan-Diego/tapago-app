import { describe, expect, it } from 'vitest';

import { balanceFromEntries, entrySchema, reversalEntry, reversalId } from './ledger';
import { dailiesFromEntries } from './stats';
import {
  chargedDays,
  isTaskLate,
  taskEarnEntry,
  taskPenaltyEntry,
  taskPenaltyId,
  taskSchema,
  unchargedDays,
  type Task,
} from './tasks';

const at = new Date('2026-12-12T15:00:00Z');
const task: Task = {
  ...taskSchema.parse({
    name: 'Dentista',
    value: 2000,
    minutes: 60,
    day: '2026-12-10',
    status: 'open',
    openDay: '2026-12-10',
    createdAt: at,
  }),
  id: 't1',
};

describe('tarefas do dia (R21)', () => {
  it('só atrasa depois que o dia dela acaba', () => {
    expect(isTaskLate(task, '2026-12-10')).toBe(false);
    expect(isTaskLate(task, '2026-12-11')).toBe(true);
  });

  it.each([
    ['no próprio dia', {}, '2026-12-10', []],
    ['no dia seguinte', {}, '2026-12-11', ['2026-12-10']],
    [
      'depois de dias sem abrir o app',
      {},
      '2026-12-13',
      ['2026-12-10', '2026-12-11', '2026-12-12'],
    ],
    ['com parte já descontada', { chargedThrough: '2026-12-11' }, '2026-12-13', ['2026-12-12']],
    ['com tudo descontado', { chargedThrough: '2026-12-12' }, '2026-12-13', []],
    ['fechada', { status: 'late' as const }, '2026-12-13', []],
  ])('%s, desconta os dias que faltam', (_label, change, today, expected) => {
    expect(unchargedDays({ ...task, ...change }, today)).toEqual(expected);
  });

  it('conta os dias já descontados', () => {
    expect(chargedDays(task)).toBe(0);
    expect(chargedDays({ ...task, chargedThrough: '2026-12-11' })).toBe(2);
  });

  it('os lançamentos passam no esquema e contam no dia certo', () => {
    const earn = taskEarnEntry(task, at, 'web');
    const penalty = taskPenaltyEntry(task, '2026-12-11', at, 'web');
    expect(entrySchema.parse(earn)).toEqual(earn);
    expect(entrySchema.parse(penalty)).toEqual(penalty);

    const id = taskPenaltyId('t1', '2026-12-11');
    const entries = [
      { ...earn, id: 'e1' },
      { ...penalty, id },
    ];
    expect(balanceFromEntries(entries)).toBe(0);
    const dailies = dailiesFromEntries(entries, 'America/Sao_Paulo');
    expect(dailies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: '2026-12-10', earned: 2000, posCount: 1, posMin: 60 }),
        // Desconta sem contar como deslize nem como tempo perdido.
        expect.objectContaining({ date: '2026-12-11', lost: 2000, negCount: 0, negMin: 0 }),
      ]),
    );

    const undone = { ...reversalEntry({ ...penalty, id }, at, 'web'), id: reversalId(id) };
    expect(entrySchema.safeParse(undone).success).toBe(true);
    expect(balanceFromEntries([...entries, undone])).toBe(2000);
  });
});
