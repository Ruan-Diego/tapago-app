import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_STREAK_STEP,
  activityFormSchema,
  parseHabitTarget,
  reaisInput,
  resizeReminderTimes,
  type Activity,
  type ActivityFormInput,
  type ActivityValues,
} from '@tapago/core';
import { activitiesRepository } from '@tapago/data';
import { Button, Sheet, ToggleRow, colors, fonts, fontSizes } from '@tapago/ui';
import { useState } from 'react';
import { useController, useForm, useWatch, type Path } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/auth/FormField';
import { KindPicker } from '@/forms/KindPicker';
import { useFilled } from '@/forms/useFilled';
import { save } from '@/ledger/actions';
import { showToast } from '@/ledger/toast';
import { confirm } from '@/platform/confirm';
import { BLOCKED_HINT } from '@/platform/notifications';
import { REMINDERS_HERE } from '@/platform/reminders';
import { useAlertPermission } from '@/platform/useAlertPermission';
import { TaskForm } from '@/tasks/TaskForm';

type Kind = ActivityFormInput['kind'] | 'task';

const KINDS: { value: Kind; title: string; hint: string }[] = [
  { value: 'positive', title: '+ Positiva', hint: 'ganha dinheiro' },
  { value: 'negative', title: '− Negativa', hint: 'perde dinheiro' },
  { value: 'task', title: 'Tarefa', hint: 'só para hoje' },
];

interface ActivitySheetProps {
  uid: string;
  /** Ausente ao criar. */
  activity?: Activity;
  onClose: () => void;
}

/** Criar, editar e arquivar atividade (ACT-01, ACT-02), ou criar uma tarefa do dia (TASK-01). */
export function ActivitySheet({ uid, activity, onClose }: ActivitySheetProps) {
  const { control, handleSubmit, getValues } = useForm<ActivityFormInput, unknown, ActivityValues>({
    resolver: zodResolver(activityFormSchema),
    defaultValues: activity
      ? {
          kind: activity.kind,
          name: activity.name,
          description: activity.description,
          value: reaisInput(activity.value),
          minutes: String(activity.minutes),
          streakStep: reaisInput(activity.streakStep),
          isHabit: Boolean(activity.habit),
          habitTarget: activity.habit ? String(activity.habit.target) : '',
          habitBonus: activity.habit ? reaisInput(activity.habit.bonus) : '',
          hasReminders: Boolean(activity.habit?.reminders),
          reminderTimes: activity.habit?.reminders ?? [],
        }
      : {
          kind: 'positive',
          name: '',
          description: '',
          value: '',
          minutes: '30',
          streakStep: reaisInput(DEFAULT_STREAK_STEP),
          isHabit: false,
          habitTarget: '',
          habitBonus: '',
          hasReminders: false,
          reminderTimes: [],
        },
  });
  const { field: kind } = useController({ control, name: 'kind' });
  const negative = useWatch({ control, name: 'kind' }) === 'negative';
  const { field: isHabit } = useController({ control, name: 'isHabit' });
  const { field: hasReminders } = useController({ control, name: 'hasReminders' });
  const { field: reminderTimes } = useController({ control, name: 'reminderTimes' });
  const target = parseHabitTarget(useWatch({ control, name: 'habitTarget' }));
  const { permission, request } = useAlertPermission();
  const [task, setTask] = useState(false);

  const habit = !negative && isHabit.value;
  // Um horário por vez do dia; sem uma meta válida ainda não dá para saber quantos.
  const times = hasReminders.value && target !== null ? target : 0;
  const required: Path<ActivityFormInput>[] = ['name', 'value', 'minutes'];
  if (habit) {
    required.push('habitTarget', 'habitBonus');
    for (let index = 0; index < times; index += 1) required.push(`reminderTimes.${index}`);
  }
  const filled = useFilled(control, required);

  /** Os campos de horário acompanham as vezes por dia. */
  function fitTimes(count: number | null) {
    if (count !== null) {
      reminderTimes.onChange(resizeReminderTimes(reminderTimes.value ?? [], count));
    }
  }

  function toggleReminders(value: boolean) {
    hasReminders.onChange(value);
    if (!value) return;
    fitTimes(target);
    // Ligar o lembrete é o momento de pedir a permissão do aparelho.
    if (!REMINDERS_HERE || permission !== 'default') return;
    request().catch((error: unknown) => {
      console.warn('Não foi possível pedir a permissão de notificação.', error);
    });
  }

  function chooseKind(value: Kind) {
    setTask(value === 'task');
    if (value !== 'task') kind.onChange(value);
  }

  const submit = handleSubmit((values) => {
    if (activity) {
      save(activitiesRepository.update(uid, activity.id, values));
      showToast(`${values.name} — atividade salva.`);
    } else {
      save(activitiesRepository.create(uid, values));
      showToast(`${values.name} — atividade criada.`, values.kind === 'negative' ? '−' : '+');
    }
    onClose();
  });

  async function archive(target: Activity) {
    const proceed = await confirm({
      title: `Arquivar "${target.name}"?`,
      message: 'Ela some da lista. O histórico continua como está.',
      confirmLabel: 'Arquivar',
    });
    if (!proceed) return;
    save(activitiesRepository.archive(uid, target.id));
    showToast(`${target.name} — arquivada.`);
    onClose();
  }

  const picker = activity ? null : (
    <KindPicker options={KINDS} value={task ? 'task' : kind.value} onChange={chooseKind} />
  );

  if (task) {
    return (
      <Sheet title="Nova tarefa do dia" onClose={onClose}>
        {picker}
        <TaskForm uid={uid} initialName={getValues('name')} onDone={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet title={activity ? 'Editar atividade' : 'Nova atividade'} onClose={onClose}>
      {picker}
      <FormField
        control={control}
        name="name"
        label="Nome"
        placeholder={negative ? 'Ex.: Scrollar demais no TikTok' : 'Ex.: Tirar o lixo'}
      />
      <FormField
        control={control}
        name="description"
        label="Descrição (opcional)"
        placeholder={
          negative ? 'Ex.: Mais de 30 minutos seguidos' : 'Ex.: Antes das 22h, saco amarrado'
        }
      />
      <View style={styles.row}>
        <View style={styles.cell}>
          <FormField
            control={control}
            name="value"
            label={negative ? 'Você perde (R$)' : 'Você ganha (R$)'}
            keyboardType="decimal-pad"
            placeholder="10"
          />
        </View>
        <View style={styles.cell}>
          <FormField
            control={control}
            name="minutes"
            label={negative ? 'Tempo perdido (min)' : 'Leva (min)'}
            keyboardType="number-pad"
            placeholder="30"
          />
        </View>
      </View>
      {negative ? (
        <Text style={styles.note}>
          O custo sobe a cada registro: o 2º cobra o dobro do valor, o 3º o triplo, e assim por
          diante. Ele não zera sozinho: você zera no cartão da atividade.
        </Text>
      ) : (
        <>
          <View style={styles.group}>
            <FormField
              control={control}
              name="streakStep"
              label="Aumento por dia de sequência (R$)"
              keyboardType="decimal-pad"
              placeholder="0"
            />
            <Text style={styles.note}>
              Cada dia seguido soma isso ao valor. Um dia sem fazer volta ao início. Use 0 para o
              valor não mudar.
            </Text>
          </View>
          <ToggleRow
            label="É um hábito diário?"
            hint="Paga um bônus ao completar as vezes do dia."
            value={isHabit.value}
            onChange={isHabit.onChange}
          />
          {isHabit.value ? (
            <>
              <FormField
                control={control}
                name="habitTarget"
                label="Quantas vezes por dia?"
                keyboardType="number-pad"
                placeholder="3"
                onBlur={() => fitTimes(target)}
              />
              <FormField
                control={control}
                name="habitBonus"
                label="Bônus ao completar (R$)"
                keyboardType="decimal-pad"
                placeholder="50"
              />
              <ToggleRow
                label="Lembretes"
                hint={`Um aviso para cada vez do dia. Não toca se você já fez.${
                  REMINDERS_HERE ? '' : ' Chega no celular Android.'
                }`}
                value={hasReminders.value ?? false}
                onChange={toggleReminders}
              />
              {hasReminders.value && target === null ? (
                <Text style={styles.note}>
                  Diga quantas vezes por dia para escolher os horários.
                </Text>
              ) : null}
              {times > 0 ? (
                <View style={styles.times}>
                  {Array.from({ length: times }, (_, index) => (
                    <View key={index} style={styles.time}>
                      <FormField
                        control={control}
                        name={`reminderTimes.${index}`}
                        label={times === 1 ? 'Horário' : `${index + 1}ª vez`}
                        placeholder="08:00"
                        maxLength={5}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              {hasReminders.value && REMINDERS_HERE && permission === 'denied' ? (
                <Text style={styles.note}>{BLOCKED_HINT}</Text>
              ) : null}
            </>
          ) : null}
        </>
      )}
      <Button
        label={negative ? 'Salvar atividade negativa' : 'Salvar atividade'}
        variant="accent"
        disabled={!filled}
        onPress={() => void submit()}
      />
      {activity ? (
        <Button label="Arquivar" variant="outline" onPress={() => void archive(activity)} />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, minWidth: 0 },
  group: { gap: 6 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  time: { flexGrow: 1, flexBasis: 96, maxWidth: 160 },
  note: {
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.graphite,
  },
});
