import { activeInOrder, formatMoney, type ShopItem, type ShopItemKind } from '@tapago/core';
import {
  Appear,
  PillButton,
  SIDEBAR_BREAKPOINT,
  colors,
  fonts,
  fontSizes,
  spacing,
} from '@tapago/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { buyItem, redeemItem } from '@/ledger/actions';
import { useLedger } from '@/ledger/store';
import { Screen } from '@/navigation/Screen';
import { PageHeading } from '@/navigation/PageHeading';
import { useSession } from '@/session/store';
import { PurchaseSheet } from '@/shop/PurchaseSheet';
import { ReceiptModal } from '@/shop/ReceiptModal';
import type { Receipt } from '@/shop/receipt';
import { RedeemSheet } from '@/shop/RedeemSheet';
import { ShopCard } from '@/shop/ShopCard';
import { ShopItemSheet } from '@/shop/ShopItemSheet';

/** As duas seções da loja (SHOP-05). */
const SECTIONS: { kind: ShopItemKind; title: string; add: string; empty: string }[] = [
  {
    kind: 'timed',
    title: 'Lazer à venda',
    add: 'Novo lazer',
    empty: 'Nenhum lazer à venda. Em “+ Novo”, coloque o seu com preço e duração.',
  },
  {
    kind: 'single',
    title: 'Resgate de recompensas',
    add: 'Nova recompensa',
    empty:
      'Recompensas sem tempo, como um tênis novo ou dormir até mais tarde. Em “+ Novo”, coloque a primeira.',
  },
];

export default function Shop() {
  const wide = useWindowDimensions().width >= SIDEBAR_BREAKPOINT;
  const uid = useSession((state) => state.user?.uid);
  const balance = useSession((state) => state.profile?.balance);
  const shopItems = useLedger((state) => state.shopItems);
  /** O tipo ao criar; o item ao editar. */
  const [editing, setEditing] = useState<ShopItem | ShopItemKind | null>(null);
  const items = activeInOrder(shopItems ?? []);
  const [buying, setBuying] = useState<ShopItem | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  return (
    <Screen>
      <PageHeading eyebrow="Loja" title={'Gaste o que\nvocê ganhou.'}>
        {balance === undefined
          ? 'Compre o seu lazer com o saldo.'
          : `Você tem ${formatMoney(balance)}. O lazer você usa agora ou guarda.`}
      </PageHeading>
      {SECTIONS.map((section) => {
        const shown = items.filter((item) => item.kind === section.kind);
        return (
          <View key={section.kind} style={styles.section}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>
                {section.title}
              </Text>
              <PillButton
                label="+ Novo"
                accessibilityLabel={section.add}
                onPress={() => setEditing(section.kind)}
              />
            </View>
            {shopItems === null ? (
              <Text style={styles.hint}>Carregando…</Text>
            ) : shown.length === 0 ? (
              <Text style={styles.hint}>{section.empty}</Text>
            ) : (
              <View style={styles.grid}>
                {shown.map((item) => (
                  <Appear key={item.id} style={wide ? styles.cellWide : styles.cell}>
                    <ShopCard
                      item={item}
                      balance={balance}
                      onBuy={setBuying}
                      onEdit={setEditing}
                      style={styles.fill}
                    />
                  </Appear>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {editing && uid ? (
        <ShopItemSheet
          uid={uid}
          item={typeof editing === 'string' ? undefined : editing}
          initialKind={typeof editing === 'string' ? editing : undefined}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {buying?.kind === 'single' ? (
        <RedeemSheet
          item={buying}
          onClose={() => setBuying(null)}
          onConfirm={() => {
            setReceipt(redeemItem(buying));
            setBuying(null);
          }}
        />
      ) : buying ? (
        <PurchaseSheet
          item={buying}
          onClose={() => setBuying(null)}
          onChoose={(useNow) => {
            setReceipt(buyItem(buying, useNow));
            setBuying(null);
          }}
        />
      ) : null}
      {receipt ? (
        <ReceiptModal
          receipt={receipt}
          onClose={() => setReceipt(null)}
          onSeeTimer={() => {
            setReceipt(null);
            router.navigate('/inventory');
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.display, fontSize: fontSizes.title, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.label, color: colors.graphite },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Dois por linha no celular: a base abaixo de 50% deixa espaço para o intervalo.
  cell: { flexBasis: '47%', flexGrow: 1, maxWidth: '49%' },
  cellWide: { width: 240 },
  fill: { flexGrow: 1 },
});
