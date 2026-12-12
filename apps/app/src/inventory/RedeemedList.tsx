import { entryDay, formatMoney } from '@tapago/core';
import { Button, Card, colors, fonts, fontSizes, spacing } from '@tapago/ui';
import { StyleSheet, Text, View } from 'react-native';

import { whenLabel } from '@/history/whenLabel';

import { useRedeemed } from './useRedeemed';

interface RedeemedListProps {
  uid: string | undefined;
  today: string;
  timeZone: string;
}

/** Recompensas resgatadas (INV-03): já valeram na hora, não há o que começar. */
export function RedeemedList({ uid, today, timeZone }: RedeemedListProps) {
  const { page, failed, loadMore } = useRedeemed(uid);

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>
        Recompensas resgatadas
      </Text>
      {page && page.entries.length > 0 ? (
        <Card>
          {page.entries.map((entry, index) => (
            <View key={entry.id} style={[styles.row, index === 0 && styles.first]}>
              <View style={styles.texts}>
                <Text style={styles.name}>{entry.name}</Text>
                <Text style={styles.when}>
                  {whenLabel(entry.at, today, timeZone, entryDay(entry, timeZone))}
                </Text>
              </View>
              <Text style={styles.amount}>−{formatMoney(entry.value)}</Text>
            </View>
          ))}
          {page.hasMore ? <Button label="Ver mais" variant="secondary" onPress={loadMore} /> : null}
        </Card>
      ) : failed ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Não foi possível carregar as recompensas.
        </Text>
      ) : (
        <Text style={styles.hint}>
          {page ? 'Nenhuma ainda. Na Loja, resgate uma recompensa avulsa.' : 'Carregando…'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { fontFamily: fonts.display, fontSize: fontSizes.title, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.label, color: colors.graphite },
  error: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.small, color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.track,
  },
  first: { borderTopWidth: 0, paddingTop: 0 },
  texts: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.bodySemiBold, fontSize: fontSizes.label, color: colors.ink },
  when: {
    marginTop: 2,
    fontFamily: fonts.body,
    fontSize: fontSizes.caption,
    color: colors.graphite,
  },
  amount: { fontFamily: fonts.display, fontSize: 15, color: colors.ink },
});
