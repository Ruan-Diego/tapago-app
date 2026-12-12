import { StyleSheet, Text } from 'react-native';

import { PressableScale } from './PressableScale';
import { MIN_TOUCH, colors, fonts, fontSizes, radii, spacing } from './tokens';

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  /** Quando o rótulo sozinho não diz sobre o que é o botão. */
  accessibilityLabel?: string;
  /** `accent`: a ação principal da tela, no destaque verde. */
  variant?: 'outline' | 'accent';
}

/** Botão pequeno, usado ao lado dos títulos ("+ Nova"). */
export function PillButton({
  label,
  onPress,
  accessibilityLabel,
  variant = 'outline',
}: PillButtonProps) {
  const accent = variant === 'accent';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.pill, accent && styles.accent]}
    >
      <Text style={[styles.label, accent && styles.onAccent]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accent: { backgroundColor: colors.accent, borderColor: colors.accent },
  label: { fontFamily: fonts.bodySemiBold, fontSize: fontSizes.label, color: colors.ink },
  onAccent: { color: colors.onAccent },
});
