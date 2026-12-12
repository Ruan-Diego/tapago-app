import {
  activeInOrder,
  emptyDaily,
  formatMoney,
  isMissionVisible,
  weeklyProgress,
  type Activity,
  type ActivityKind,
  type Task,
} from '@tapago/core';
import {
  Button,
  Appear,
  Card,
  CountingMoney,
  PillButton,
  ProgressBar,
  SIDEBAR_BREAKPOINT,
  colors,
  fonts,
  fontSizes,
  radii,
  spacing,
} from '@tapago/ui';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { ActivityCard } from '@/activities/ActivityCard';
import { ActivitySections, numberLabel } from '@/activities/ActivitySections';
import { ActivitySheet } from '@/activities/ActivitySheet';
import { ReorderRow } from '@/activities/ReorderRow';
import { moveActivity, registerActivity, resetPenalty } from '@/ledger/actions';
import { useLedger } from '@/ledger/store';
import { useToday } from '@/ledger/useToday';
import { MissionCard } from '@/missions/MissionCard';
import { Screen } from '@/navigation/Screen';
import { useDisplayName } from '@/profile/useDisplayName';
import { useSession } from '@/session/store';
import { TaskList } from '@/tasks/TaskList';
import { TaskSheet } from '@/tasks/TaskSheet';

const SECTIONS: { kind: ActivityKind; title: string; hint: string; empty: string }[] = [
  {
    kind: 'positive',
    title: '+ Ganham dinheiro',
    hint: 'toque quando fizer',
    empty: 'Nenhuma atividade positiva ainda.',
  },
  {
    kind: 'negative',
    title: '− Custam dinheiro',
    hint: 'registre quando acontecer',
    empty: 'Nenhuma atividade negativa ainda.',
  },
];

function greeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Bom dia';
  return hour < 18 ? 'Boa tarde' : 'Boa noite';
}

/** A data do dia que está valendo: antes de ele virar (R19), ainda é a de ontem. */
function dateLabel(today: string): string {
  return new Date(`${today}T00:00:00Z`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export default function Activities() {
  const wide = useWindowDimensions().width >= SIDEBAR_BREAKPOINT;
  const uid = useSession((state) => state.user?.uid);
  const profile = useSession((state) => state.profile);
  const activities = useLedger((state) => state.activities);
  const dailies = useLedger((state) => state.dailies);
  const missions = useLedger((state) => state.missions);
  const tasks = useLedger((state) => state.tasks);
  const today = useToday();
  const firstName = useDisplayName().split(/\s+/)[0];
  /** `'new'` ao criar; a atividade ao editar. */
  const [editing, setEditing] = useState<Activity | 'new' | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  /** Modo de ordenar (ACT-06): as setas trocam os cartões de lugar. */
  const [ordering, setOrdering] = useState(false);

  const todayTotals = dailies?.find((daily) => daily.date === today) ?? emptyDaily(today);
  const week = weeklyProgress(dailies ?? [], today, profile?.weeklyGoal ?? 0);
  const active = activeInOrder(activities ?? []);
  const countLabel = todayTotals.posCount === 1 ? '1 feita' : `${todayTotals.posCount} feitas`;
  const net = todayTotals.earned - todayTotals.lost;
  const openNew = () => setEditing('new');
  const edit = useCallback((activity: Activity) => setEditing(activity), []);
  const reset = useCallback((activity: Activity) => void resetPenalty(activity), []);

  const mission = missions?.missions.find((candidate) => candidate.date === today);
  const missionCard =
    mission && activities && isMissionVisible(mission, activities) ? (
      <MissionCard mission={mission} activities={activities} counts={todayTotals.counts} />
    ) : null;

  // Sem o agregado do dia, não dá para saber se o hábito completou.
  const locked = !profile || dailies === null;

  const orderButton =
    active.length > 1 ? (
      <PillButton
        label={ordering ? 'Pronto' : 'Ordenar'}
        accessibilityLabel={ordering ? 'Terminar de ordenar' : 'Mudar a ordem das atividades'}
        onPress={() => setOrdering((current) => !current)}
      />
    ) : null;

  const goal =
    week.goal > 0 ? (
      <Card style={wide && styles.stat}>
        <View style={styles.goalHeader}>
          <Text style={styles.goalTitle}>Meta da semana</Text>
          <Text style={styles.goalValue}>
            {formatMoney(week.earned)} de {formatMoney(week.goal)}
          </Text>
        </View>
        <ProgressBar label="Meta da semana" value={week.percent} max={100} style={styles.track} />
      </Card>
    ) : null;

  return (
    <Screen>
      {wide ? (
        <>
          <View style={styles.wideHeader}>
            <View>
              <Text style={styles.date}>{dateLabel(today)}</Text>
              <Text accessibilityRole="header" style={styles.greeting}>
                {greeting(new Date())}, {firstName}.
              </Text>
            </View>
            <View style={styles.headerActions}>
              {orderButton}
              <Button label="+ Nova atividade" variant="accent" onPress={openNew} />
            </View>
          </View>
          <View style={styles.stats}>
            <View style={[styles.stat, styles.balanceCard]}>
              <Text style={[styles.caption, styles.captionOnInk]}>Saldo disponível</Text>
              {profile ? (
                <CountingMoney cents={profile.balance} style={[styles.statValue, styles.onInk]} />
              ) : (
                <Text style={[styles.statValue, styles.onInk]}>—</Text>
              )}
            </View>
            <Card style={styles.stat}>
              <Text style={styles.caption}>Hoje</Text>
              <Text style={styles.statValue}>
                {net > 0 ? '+' : ''}
                {formatMoney(net)}
              </Text>
              <Text style={styles.statHint}>
                +{formatMoney(todayTotals.earned)} ganhos · −{formatMoney(todayTotals.lost)}{' '}
                perdidos · {countLabel}
              </Text>
            </Card>
            {goal}
          </View>
          {missionCard}
        </>
      ) : (
        <>
          <View>
            <Text style={styles.caption}>Saldo disponível</Text>
            {profile ? (
              <CountingMoney cents={profile.balance} style={styles.balance} />
            ) : (
              <Text style={styles.balance}>—</Text>
            )}
            <View style={styles.chips}>
              <Text style={[styles.chip, styles.chipEarned]}>
                Hoje +{formatMoney(todayTotals.earned)}
              </Text>
              {todayTotals.lost > 0 ? (
                <Text style={[styles.chip, styles.chipLost]}>−{formatMoney(todayTotals.lost)}</Text>
              ) : null}
              <Text style={[styles.chip, styles.chipCount]}>{countLabel}</Text>
            </View>
          </View>
          {missionCard}
          {goal}
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.title}>
              Atividades
            </Text>
            <View style={styles.headerActions}>
              {orderButton}
              <PillButton
                label="+ Nova"
                accessibilityLabel="Nova atividade"
                variant="accent"
                onPress={openNew}
              />
            </View>
          </View>
        </>
      )}

      {activities === null ? (
        <Text style={styles.hint}>Carregando…</Text>
      ) : (
        <>
          {active.length === 0 ? (
            <View style={styles.welcome}>
              <Text style={styles.welcomeText}>
                <Text style={styles.welcomeStrong}>Comece por aqui:</Text> crie o que você quer
                fazer mais e o que quer evitar. Depois, um toque no valor registra.
              </Text>
            </View>
          ) : null}
          <TaskList
            tasks={tasks?.tasks ?? []}
            today={today}
            disabled={!profile}
            wide={wide}
            onEdit={setEditingTask}
          />
          {wide && !ordering ? (
            <ActivitySections
              activities={active}
              today={today}
              counts={todayTotals.counts}
              disabled={locked}
              onRegister={registerActivity}
              onEdit={edit}
              onResetPenalty={reset}
            />
          ) : (
            <View style={[styles.columns, wide && styles.columnsWide]}>
              {SECTIONS.map((section) => {
                const items = active.filter((activity) => activity.kind === section.kind);
                return (
                  <View key={section.kind} style={[styles.list, wide && styles.column]}>
                    <View style={styles.listHeader}>
                      <Text accessibilityRole="header" style={styles.listTitle}>
                        {section.title}
                      </Text>
                      <Text style={styles.hint}>
                        {ordering ? 'use as setas para mudar a ordem' : section.hint}
                      </Text>
                    </View>
                    {items.map((activity, index) => (
                      <Appear key={activity.id}>
                        {ordering ? (
                          <ReorderRow
                            activity={activity}
                            number={numberLabel(section.kind, index)}
                            first={index === 0}
                            last={index === items.length - 1}
                            onMove={(moved, direction) => moveActivity(items, moved.id, direction)}
                          />
                        ) : (
                          <ActivityCard
                            activity={activity}
                            number={numberLabel(section.kind, index)}
                            today={today}
                            todayCount={todayTotals.counts[activity.id] ?? 0}
                            disabled={locked}
                            onRegister={registerActivity}
                            onEdit={edit}
                            onResetPenalty={reset}
                          />
                        )}
                      </Appear>
                    ))}
                    {items.length === 0 ? <Text style={styles.hint}>{section.empty}</Text> : null}
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}

      {editing && uid ? (
        <ActivitySheet
          uid={uid}
          activity={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {editingTask && uid ? (
        <TaskSheet uid={uid} task={editingTask} onClose={() => setEditingTask(null)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  caption: {
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.caption,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.graphite,
  },
  captionOnInk: { color: colors.onInkMuted },
  onInk: { color: colors.onSurfaceInk },
  balance: {
    fontFamily: fonts.displayBold,
    fontSize: fontSizes.display,
    letterSpacing: -3,
    color: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  chip: {
    overflow: 'hidden',
    borderRadius: radii.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.small,
    color: colors.ink,
  },
  chipEarned: { backgroundColor: colors.accent, color: colors.onAccent },
  chipLost: { borderWidth: 1.5, borderColor: colors.ink, paddingVertical: 5 },
  chipCount: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    fontFamily: fonts.body,
    color: colors.slate,
  },
  goalHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  goalTitle: { fontFamily: fonts.bodySemiBold, fontSize: fontSizes.small, color: colors.ink },
  goalValue: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.slate },
  track: { marginTop: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: { fontFamily: fonts.display, fontSize: fontSizes.title, color: colors.ink },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wideHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  date: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.graphite },
  greeting: { fontFamily: fonts.displayBold, fontSize: 44, letterSpacing: -1.5, color: colors.ink },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stat: { flexGrow: 1, flexBasis: 240, padding: spacing.xl },
  balanceCard: { backgroundColor: colors.surfaceInk, borderRadius: radii.xl },
  statValue: {
    marginTop: 6,
    fontFamily: fonts.displayBold,
    fontSize: 44,
    letterSpacing: -1.5,
    color: colors.ink,
  },
  statHint: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.slate },
  welcome: { backgroundColor: colors.surfaceInk, borderRadius: radii.xl, padding: spacing.lg },
  welcomeText: {
    fontFamily: fonts.body,
    fontSize: fontSizes.label,
    lineHeight: 21,
    color: colors.onSurfaceInk,
  },
  welcomeStrong: { fontFamily: fonts.bodyBold, color: colors.accent },
  columns: { gap: spacing.xl },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  list: { gap: 10 },
  listHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  listTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: fontSizes.caption,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.caption, color: colors.graphite },
});
