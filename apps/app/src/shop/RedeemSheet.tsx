import { formatMoney, type ShopItem } from '@tapago/core';
import { Button, Sheet, colors, fonts, spacing } from '@tapago/ui';
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/session/store';

interface RedeemSheetProps {
  item: ShopItem;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmar o resgate de uma recompensa avulsa (SHOP-05): é na hora, sem guardar. */
export function RedeemSheet({ item, onConfirm, onClose }: RedeemSheetProps) {
  const balance = useSession((state) => state.profile?.balance);
  const confirmed = useRef(false);

  /** Um toque duplo não resgata duas vezes. */
  function confirm() {
    if (confirmed.current) return;
    confirmed.current = true;
    onConfirm();
  }

  return (
    <Sheet title={item.name} onClose={onClose}>
      <Text style={styles.text}>
        Resgatar por {formatMoney(item.value)}.
        {balance === undefined ? '' : ` Você fica com ${formatMoney(balance - item.value)}.`} Vale
        na hora, e dá para resgatar de novo quando quiser.
      </Text>
      <View style={styles.actions}>
        <Button label="Cancelar" variant="secondary" style={styles.action} onPress={onClose} />
        <Button label="Resgatar" variant="accent" style={styles.action} onPress={confirm} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.slate },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});
