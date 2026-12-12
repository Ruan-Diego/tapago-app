import type { Activity, ActivityKind, Daily } from '@tapago/core';
import { Appear, MIN_TOUCH, colors, fonts, fontSizes, radii, spacing } from '@tapago/ui';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { ActivityCard } from './ActivityCard';

/** A partir desta largura da janela cabem três cartões por linha ao lado do menu. */
const THREE_COLUMNS = 1280;

/** "01", "02"… nas positivas; "−01", "−02"… nas negativas. */
export function numberLabel(kind: ActivityKind, index: number): string {
  return `${kind === 'negative' ? '−' : ''}${String(index + 1).padStart(2, '0')}`;
}

type GroupKey = 'habits' | 'positive' | 'negative';

const GROUPS: { key: GroupKey; title: string; hint: string; empty: string | null }[] = [
  // Sem nenhum hábito, a seção some: ele nasce ao editar uma atividade que ganha dinheiro.
  { key: 'habits', title: 'Hábitos diários', hint: 'bônus ao completar o dia', empty: null },
  {
    key: 'positive',
    title: '+ Ganham dinheiro',
    hint: 'toque quando fizer',
    empty: 'Nenhuma atividade positiva ainda.',
  },
  {
    key: 'negative',
    title: '− Custam dinheiro',
    hint: 'registre quando acontecer',
    empty: 'Nenhuma atividade negativa ainda.',
  },
];

const groupOf = ({ kind, habit }: Activity): GroupKey =>
  kind === 'positive' && habit ? 'habits' : kind;

interface ActivitySectionsProps {
  /** As não arquivadas, em ordem. */
  activities: readonly Activity[];
  today: string;
  /** Registros de hoje por atividade. */
  counts: Daily['counts'];
  disabled: boolean;
  onRegister: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onResetPenalty: (activity: Activity) => void;
}

/**
 * Na web larga: uma seção recolhível por tipo, com os cartões em grade, em vez de duas colunas
 * empilhadas (ACT-08).
 */
export function ActivitySections({
  activities,
  today,
  counts,
  disabled,
  onRegister,
  onEdit,
  onResetPenalty,
}: ActivitySectionsProps) {
  const three = useWindowDimensions().width >= THREE_COLUMNS;
  // O número é o da ordem no tipo, o mesmo do celular, mesmo com os hábitos à parte.
  const numbers = new Map<string, string>();
  const next: Record<ActivityKind, number> = { positive: 0, negative: 0 };
  for (const { id, kind } of activities) {
    numbers.set(id, numberLabel(kind, next[kind]));
    next[kind] += 1;
  }
  const hasHabits = activities.some((activity) => groupOf(activity) === 'habits');

  return (
    <View style={styles.sections}>
      {GROUPS.map((group) => {
        const items = activities.filter((activity) => groupOf(activity) === group.key);
        // Se toda positiva é hábito, a seção das positivas não está vazia de verdade.
        if (items.length === 0 && (!group.empty || (group.key === 'positive' && hasHabits))) {
          return null;
        }
        return (
          <Section key={group.key} title={group.title} hint={group.hint} count={items.length}>
            {items.length === 0 ? (
              <Text style={styles.hint}>{group.empty}</Text>
            ) : (
              <View style={styles.grid}>
                {items.map((activity) => (
                  <Appear key={activity.id} style={three ? styles.third : styles.half}>
                    <ActivityCard
                      activity={activity}
                      number={numbers.get(activity.id) ?? ''}
                      today={today}
                      todayCount={counts[activity.id] ?? 0}
                      disabled={disabled}
                      onRegister={onRegister}
                      onEdit={onEdit}
                      onResetPenalty={onResetPenalty}
                      fill
                    />
                  </Appear>
                ))}
              </View>
            )}
          </Section>
        );
      })}
    </View>
  );
}

interface SectionProps {
  title: string;
  hint: string;
  count: number;
  children: ReactNode;
}

function Section({ title, hint, count, children }: SectionProps) {
  const [open, setOpen] = useState(true);
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count}`}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen((current) => !current)}
        style={styles.header}
      >
        <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.count}>{count}</Text>
        <Text style={[styles.hint, styles.headerHint]}>{open ? hint : 'mostrar'}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.xl },
  section: { gap: 10 },
  header: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  chevron: { width: 16, fontFamily: fonts.bodyBold, fontSize: 16, color: colors.ink },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: fontSizes.caption,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  count: {
    overflow: 'hidden',
    minWidth: 22,
    textAlign: 'center',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.track,
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.caption,
    color: colors.ink,
  },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.caption, color: colors.graphite },
  headerHint: { marginLeft: 'auto' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // O teto impede que o último cartão de uma linha incompleta se estique.
  half: { flexBasis: '47%', flexGrow: 1, maxWidth: '49.4%' },
  third: { flexBasis: '31%', flexGrow: 1, maxWidth: '32.7%' },
});
