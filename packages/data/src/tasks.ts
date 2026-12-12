import { taskSchema, type Entry, type Task, type TaskValues } from '@tapago/core';

import { backend } from './backend';
import { commitEntry, type WrittenEntry } from './commitEntry';
import { parseDocs } from './parse';
import type { Unsubscribe } from './types';
import {
  chargeTaskOps,
  closeTaskOp,
  completeTaskOps,
  createTaskOp,
  paths,
  undoPenaltyOps,
  undoTaskOps,
  updateTaskOp,
  type ActionContext,
} from './writes';

export interface TasksSnapshot {
  /** As abertas, da mais atrasada à de hoje. */
  tasks: Task[];
  /** `true` enquanto o servidor ainda não confirmou o que veio do cache local. */
  fromCache: boolean;
}

/** Tarefas do dia (R21). Escritas otimistas, como nos outros repositórios. */
export const tasksRepository = {
  /** Só as abertas têm `openDay`: as fechadas não custam leitura. */
  watchOpen(
    uid: string,
    onChange: (snapshot: TasksSnapshot) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    return backend.watchQuery(
      { path: paths.tasks(uid), orderBy: { field: 'openDay', direction: 'asc' } },
      ({ docs, fromCache }) => onChange({ tasks: parseDocs(taskSchema, docs), fromCache }),
      onError,
    );
  },

  create(uid: string, values: TaskValues, day: string): Promise<void> {
    const id = backend.newId(paths.tasks(uid));
    return backend.commit([createTaskOp(uid, id, values, day, new Date())]);
  },

  update(uid: string, id: string, values: TaskValues): Promise<void> {
    return backend.commit([updateTaskOp(uid, id, values)]);
  },

  /** Feita no dia: paga a recompensa. */
  complete(context: ActionContext, task: Task): WrittenEntry {
    const entryId = backend.newId(paths.entries(context.uid));
    return commitEntry(completeTaskOps(context, task, entryId));
  },

  /** Feita com atraso ou excluída: só para de descontar. */
  close(uid: string, id: string, status: 'late' | 'dropped'): Promise<void> {
    return backend.commit([closeTaskOp(uid, id, status)]);
  },

  /** Descontar um dia sem fazer. O servidor recusa se outro aparelho já descontou. */
  charge(context: ActionContext, task: Task, missedDay: string): Promise<void> {
    return backend.commit(chargeTaskOps(context, task, missedDay));
  },

  /** Desfazer uma tarefa feita. */
  undo(context: ActionContext, entry: Entry): Promise<void> {
    return backend.commit(undoTaskOps(context, entry));
  },

  /** Devolver o desconto de um dia. */
  undoPenalty(context: ActionContext, entry: Entry): Promise<void> {
    return backend.commit(undoPenaltyOps(context, entry));
  },
};
