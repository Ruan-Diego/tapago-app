import { LIMITS } from '@tapago/core';
import { profileRepository } from '@tapago/data';
import { Card, colors, fonts, fontSizes, spacing } from '@tapago/ui';
import { StyleSheet, Text } from 'react-native';

import { HourStepper } from '@/forms/HourStepper';
import { save } from '@/ledger/actions';

import { hourLabel } from './NotificationPrefs';

/** A hora em que o dia vira, para quem vai dormir depois da meia-noite (R19). */
export function DayStart({ uid, hour }: { uid: string; hour: number }) {
  const change = (dayStartHour: number) => save(profileRepository.update(uid, { dayStartHour }));
  const example = hourLabel(Math.max(0, hour - 1));

  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={styles.caption}>
        Início do dia
      </Text>
      <HourStepper
        label="O dia começa às"
        value={hourLabel(hour)}
        earliest={hour <= 0}
        latest={hour >= LIMITS.dayStartMax}
        onEarlier={() => change(hour - 1)}
        onLater={() => change(hour + 1)}
      />
      <Text style={styles.hint}>
        {hour === 0
          ? 'O dia vira à meia-noite. Se você vai dormir mais tarde, escolha outra hora.'
          : `O que você fizer até ${example}59 ainda conta para o dia anterior: hábitos, sequências, missão, tarefas e Histórico.`}{' '}
        Vale de agora em diante: o que já foi registrado fica no dia em que estava.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  caption: {
    marginBottom: spacing.xs,
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.graphite,
  },
  hint: {
    marginTop: spacing.xs,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.graphite,
  },
});
