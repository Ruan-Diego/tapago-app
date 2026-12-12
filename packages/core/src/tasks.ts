/** Tarefas do dia (R21): avulsas, pagas se feitas no dia e descontadas a cada dia sem fazer. */
import { z } from 'zod';

import { addDays, dayRange } from './days';
import type { EntryData } from './ledger';
import { LIMITS } from './limits';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** `late`: feita depois do dia, sem ganhar nada. `dropped`: excluída. */
export const taskStatusSchema = z.enum(['open', 'done', 'late', 'dropped']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

/** Documento `users/{uid}/tasks/{id}`. */
export const taskSchema = z.object({
  name: z.string().min(1).max(LIMITS.nameMax),
  /** O que paga no dia e o que desconta por dia sem fazer. */
  value: z.number().int().min(LIMITS.valueMin).max(LIMITS.valueMax),
  minutes: z.number().int().min(LIMITS.minutesMin).max(LIMITS.minutesMax),
  /** O dia em que precisa ser feita. */
  day,
  status: taskStatusSchema,
  /** Igual a `day` enquanto aberta e ausente depois: é por este campo que as abertas são lidas. */
  openDay: day.optional(),
  /** O último dia já descontado. */
  chargedThrough: day.optional(),
  createdAt: z.date(),
});
export type Task = z.infer<typeof taskSchema> & { id: string };

export function isTaskLate(task: Pick<Task, 'day'>, today: string): boolean {
  return today > task.day;
}

/** Os dias que já acabaram sem a tarefa feita e ainda não foram descontados. */
export function unchargedDays(
  task: Pick<Task, 'day' | 'status' | 'chargedThrough'>,
  today: string,
): string[] {
  if (task.status !== 'open') return [];
  const from = task.chargedThrough ? addDays(task.chargedThrough, 1) : task.day;
  return dayRange(from, addDays(today, -1));
}

/** Quantos dias a tarefa já descontou. */
export function chargedDays(task: Pick<Task, 'day' | 'chargedThrough'>): number {
  return task.chargedThrough ? dayRange(task.day, task.chargedThrough).length : 0;
}

/** Id fixo do desconto: cada dia é descontado uma vez só, de qualquer aparelho. */
export function taskPenaltyId(taskId: string, missedDay: string): string {
  return `task_${taskId}_${missedDay}`;
}

type TaskSource = Pick<Task, 'id' | 'name' | 'value'>;

/** O desconto por um dia sem fazer. Conta no dia que passou, não no que foi lançado. */
export function taskPenaltyEntry(
  task: TaskSource,
  missedDay: string,
  at: Date,
  deviceId: string,
): EntryData {
  return {
    type: 'penalty',
    refId: task.id,
    name: task.name,
    value: task.value,
    minutes: 0,
    day: missedDay,
    at,
    deviceId,
  };
}

/** O ganho por fazer no dia. */
export function taskEarnEntry(
  task: TaskSource & Pick<Task, 'day' | 'minutes'>,
  at: Date,
  deviceId: string,
): EntryData {
  return {
    type: 'earn',
    refId: task.id,
    name: task.name,
    value: task.value,
    minutes: task.minutes,
    day: task.day,
    task: true,
    at,
    deviceId,
  };
}
