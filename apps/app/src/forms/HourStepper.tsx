import { MIN_TOUCH, colors, fonts, fontSizes, radii, spacing } from '@tapago/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface HourStepperProps {
  label: string;
  value: string;
  onEarlier: () => void;
  onLater: () => void;
  /** Fim da faixa, para um lado ou para o outro. */
  earliest?: boolean;
  latest?: boolean;
}

/** Uma hora escolhida com −/+. */
export function HourStepper({
  label,
  value,
  onEarlier,
  onLater,
  earliest = false,
  latest = false,
}: HourStepperProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Uma hora mais cedo"
          accessibilityState={{ disabled: earliest }}
          disabled={earliest}
          onPress={onEarlier}
          style={[styles.step, earliest && styles.disabled]}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.hour}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Uma hora mais tarde"
          accessibilityState={{ disabled: latest }}
          disabled={latest}
          onPress={onLater}
          style={[styles.step, latest && styles.disabled]}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  label: {
    flexShrink: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: fontSizes.label,
    color: colors.ink,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  step: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  stepText: { fontFamily: fonts.displayBold, fontSize: 20, color: colors.ink },
  hour: {
    minWidth: 44,
    textAlign: 'center',
    fontFamily: fonts.monoSemiBold,
    fontSize: fontSizes.label,
    color: colors.ink,
  },
});
