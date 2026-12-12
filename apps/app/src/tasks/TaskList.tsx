import { chargedDays, formatDuration, formatMoney, isTaskLate, type Task } from '@tapago/core';
import { Appear, PressableScale, colors, fonts, fontSizes, radii, spacing } from '@tapago/ui';
import { StyleSheet, Text, View } from 'react-native';

import { plural } from '@/history/format';
import { dayLabel } from '@/history/whenLabel';
import { completeTask } from '@/ledger/actions';

interface TaskListProps {
  /** As abertas, da mais atrasada à de hoje. */
  tasks: readonly Task[];
  today: string;
  disabled: boolean;
  wide: boolean;
  onEdit: (task: Task) => void;
}

/** As tarefas do dia, com as atrasadas primeiro (TASK-02). Sem nenhuma, a seção não aparece. */
export function TaskList({ tasks, today, disabled, wide, onEdit }: TaskListProps) {
  if (tasks.length === 0) return null;

  return (
    <View style={styles.list}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Tarefas do dia
        </Text>
        <Text style={styles.hint}>só para hoje</Text>
      </View>
      <View style={styles.grid}>
        {tasks.map((task) => {
          // Com o início do dia alterado, uma tarefa de hoje pode já ter sido descontada.
          const late = isTaskLate(task, today) || task.chargedThrough !== undefined;
          const days = chargedDays(task);
          return (
            <Appear key={task.id} style={wide ? styles.cellWide : styles.cell}>
              <View style={[styles.card, late && styles.late]}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${task.name}`}
                  onPress={() => onEdit(task)}
                  style={styles.body}
                >
                  <Text style={styles.name}>{task.name}</Text>
                  <Text style={styles.detail}>
                    {late
                      ? `era para ${dayLabel(task.day, today)} · ${
                          days > 0 ? `${plural(days, 'desconto', 'descontos')} de` : 'desconta'
                        } ${formatMoney(task.value)}${days > 0 ? '' : ' por dia'}`
                      : `≈ ${formatDuration(task.minutes)} · amanhã começa a descontar`}
                  </Text>
                </PressableScale>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={
                    late
                      ? `Concluir ${task.name} com atraso, sem ganhar`
                      : `Concluir ${task.name} e ganhar ${formatMoney(task.value)}`
                  }
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => completeTask(task)}
                  style={[styles.button, late && styles.buttonLate, disabled && styles.inactive]}
                >
                  <Text style={[styles.amount, late && styles.amountLate]}>
                    {late ? 'Concluir' : `+${formatMoney(task.value)}`}
                  </Text>
                </PressableScale>
              </View>
            </Appear>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: fontSizes.caption,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.caption, color: colors.graphite },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '100%' },
  cellWide: { flexBasis: '47%', flexGrow: 1, maxWidth: '100%' },
  card: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    paddingLeft: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  // Como nas negativas, o que está custando se diferencia pela forma, e não só pela cor.
  late: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
  body: { flex: 1, minWidth: 0, minHeight: 56, justifyContent: 'center' },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  detail: {
    marginTop: 3,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    color: colors.slate,
  },
  button: {
    minWidth: 84,
    height: 56,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.surfaceInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLate: { backgroundColor: colors.white },
  inactive: { opacity: 0.6 },
  amount: { fontFamily: fonts.display, fontSize: 17, color: colors.onSurfaceInk },
  amountLate: { fontSize: 15, color: colors.ink },
});
