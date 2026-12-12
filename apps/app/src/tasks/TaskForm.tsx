import { zodResolver } from '@hookform/resolvers/zod';
import {
  reaisInput,
  taskFormSchema,
  type Task,
  type TaskFormInput,
  type TaskValues,
} from '@tapago/core';
import { tasksRepository } from '@tapago/data';
import { Button, colors, fonts, fontSizes } from '@tapago/ui';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/auth/FormField';
import { useFilled } from '@/forms/useFilled';
import { save } from '@/ledger/actions';
import { showToast } from '@/ledger/toast';
import { useToday } from '@/ledger/useToday';

interface TaskFormProps {
  uid: string;
  /** Ausente ao criar. */
  task?: Task;
  /** O nome já digitado no formulário de atividade. */
  initialName?: string;
  onDone: () => void;
}

/** Os campos de uma tarefa do dia (TASK-01). */
export function TaskForm({ uid, task, initialName = '', onDone }: TaskFormProps) {
  const today = useToday();
  const { control, handleSubmit } = useForm<TaskFormInput, unknown, TaskValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: task
      ? { name: task.name, value: reaisInput(task.value), minutes: String(task.minutes) }
      : { name: initialName, value: '', minutes: '30' },
  });
  const filled = useFilled(control, ['name', 'value', 'minutes']);

  const submit = handleSubmit((values) => {
    if (task) {
      save(tasksRepository.update(uid, task.id, values));
      showToast(`${values.name} — tarefa salva.`);
    } else {
      save(tasksRepository.create(uid, values, today));
      showToast(`${values.name} — na lista de hoje.`);
    }
    onDone();
  });

  return (
    <>
      <FormField control={control} name="name" label="Nome" placeholder="Ex.: Pagar o condomínio" />
      <View style={styles.row}>
        <View style={styles.cell}>
          <FormField
            control={control}
            name="value"
            label="Vale (R$)"
            keyboardType="decimal-pad"
            placeholder="20"
          />
        </View>
        <View style={styles.cell}>
          <FormField
            control={control}
            name="minutes"
            label="Leva (min)"
            keyboardType="number-pad"
            placeholder="30"
          />
        </View>
      </View>
      <Text style={styles.note}>
        Feita hoje, você ganha o valor. Cada dia que passar sem fazer desconta o mesmo valor, até
        você concluir ou excluir. Concluída com atraso, ela só para de descontar.
      </Text>
      <Button
        label={task ? 'Salvar tarefa' : 'Criar tarefa'}
        variant="accent"
        disabled={!filled}
        onPress={() => void submit()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, minWidth: 0 },
  note: {
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.graphite,
  },
});
