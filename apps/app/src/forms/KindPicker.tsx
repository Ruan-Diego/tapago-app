import { colors, fonts, fontSizes, radii, spacing } from '@tapago/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface KindPickerProps<Value extends string> {
  options: readonly { value: Value; title: string; hint: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** O tipo do que se cria, no topo do formulário: muda os campos de baixo. */
export function KindPicker<Value extends string>({
  options,
  value,
  onChange,
}: KindPickerProps<Value>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo" style={styles.kinds}>
      {options.map((option) => {
        const selected = value === option.value;
        const color = selected ? colors.onSurfaceInk : colors.ink;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            onPress={() => onChange(option.value)}
            style={[styles.kind, selected && styles.selected]}
          >
            <Text style={[styles.title, { color }]}>{option.title}</Text>
            <Text style={[styles.hint, { color }]}>{option.hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', gap: spacing.sm },
  kind: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  selected: { backgroundColor: colors.surfaceInk, borderRadius: radii.md },
  title: { fontFamily: fonts.displayBold, fontSize: 16 },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.caption, marginTop: 2 },
});
