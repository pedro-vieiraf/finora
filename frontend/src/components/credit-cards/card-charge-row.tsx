import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TrackSubscriptionButton } from '@/components/recurrences/track-subscription-button';
import { AppText } from '@/components/ui/app-text';
import { ICONS, TransactionRow } from '@/components/ui/finance';
import { space } from '@/constants/design-tokens';

/** Compra (positiva) ou crédito (negativo) de cartão conectado. O toque oferece adicionar aos fixos. */
export function CardChargeRow({ cardId, chargeId, canTrack, title, detail, detailTag, amount, currency, first }: {
  cardId: string;
  chargeId: string;
  canTrack: boolean;
  title: string;
  detail: string;
  detailTag?: string;
  amount: number;
  currency: string;
  first: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View>
      <TransactionRow
        first={first}
        title={title}
        detailTag={detailTag}
        detail={detail}
        amount={amount}
        currency={currency}
        type={amount < 0 ? 'INCOME' : 'EXPENSE'}
        iconName={ICONS.card}
        onPress={canTrack ? () => setExpanded((current) => !current) : undefined}
      />
      {expanded ? (
        <View style={styles.track}>
          <AppText variant="label" tone="secondary">Esta cobrança se repete todo mês?</AppText>
          <TrackSubscriptionButton charge={{ source: 'CARD', cardId, chargeId }} description={title} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { gap: space.sm, paddingLeft: 64, paddingRight: space.lg, paddingBottom: space.md },
});
