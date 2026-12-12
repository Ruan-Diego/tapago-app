import type { Task } from '@tapago/core';
import { Button, Sheet } from '@tapago/ui';

import { dropTask } from '@/ledger/actions';

import { TaskForm } from './TaskForm';

interface TaskSheetProps {
  uid: string;
  task: Task;
  onClose: () => void;
}

/** Editar ou excluir uma tarefa do dia (TASK-04). */
export function TaskSheet({ uid, task, onClose }: TaskSheetProps) {
  async function drop() {
    if (await dropTask(task)) onClose();
  }

  return (
    <Sheet title="Editar tarefa do dia" onClose={onClose}>
      <TaskForm uid={uid} task={task} onDone={onClose} />
      <Button label="Excluir" variant="outline" onPress={() => void drop()} />
    </Sheet>
  );
}
