import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';

import { PressableScale, type PressableScaleProps } from './PressableScale';
import { MIN_TOUCH, colors, fonts, radii, spacing } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'accent';

export interface ButtonProps extends Omit<PressableScaleProps, 'children'> {
  label: string;
  /**
   * `primary`: tinta · `secondary`: branco com borda suave · `outline`: contorno de tinta ·
   * `accent`: destaque verde, e cinza enquanto desabilitado (o "salvar" dos formulários).
   */
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  icon,
  style,
  ...rest
}: ButtonProps) {
  const inactive = Boolean(disabled) || loading;
  // Verde apagado ainda parece clicável: sem os campos preenchidos, o botão fica cinza.
  const waiting = variant === 'accent' && Boolean(disabled) && !loading;
  const textColor = waiting
    ? colors.slate
    : variant === 'primary'
      ? colors.onSurfaceInk
      : variant === 'accent'
        ? colors.onAccent
        : colors.ink;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      style={[
        styles.base,
        styles[variant],
        waiting ? styles.waiting : inactive && styles.inactive,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.label, { color: textColor }]}>{label}</Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    minWidth: MIN_TOUCH,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  primary: { backgroundColor: colors.surfaceInk, borderColor: colors.surfaceInk },
  secondary: { backgroundColor: colors.white, borderColor: colors.borderStrong },
  outline: { backgroundColor: 'transparent', borderColor: colors.ink },
  accent: { backgroundColor: colors.accent, borderColor: colors.accent },
  waiting: { backgroundColor: colors.track, borderColor: colors.track },
  inactive: { opacity: 0.5 },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontFamily: fonts.displayBold, fontSize: 16 },
});
