import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { View } from 'react-native';

import { TrackSubscriptionButton } from '@/components/recurrences/track-subscription-button';
import { AppText } from '@/components/ui/app-text';
import {
  formatShortDate,
  ICONS,
  ListSurface,
  parseDateKey,
  Section,
  TransactionRow,
} from '@/components/ui/finance';
import { space } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { useOpenFinanceCardBills } from '@/hooks/use-open-finance-card-bills';
import type { OpenFinanceBillEntry, OpenFinanceCard } from '@/services/open-finance-card-bills-api';
import { formatDescriptionForDisplay } from '@/utils/display-text';

type Purchase = { entry: OpenFinanceBillEntry; card: OpenFinanceCard };

function purchaseDetail({ entry, card }: Purchase) {
  return [
    entry.date ? formatShortDate(parseDateKey(entry.date.slice(0, 10))) : null,
    card.bankName,
    entry.installmentNumber && entry.totalInstallments
      ? `parcela ${entry.installmentNumber} de ${entry.totalInstallments}`
      : null,
    entry.direction === 'CREDIT' ? 'crédito na fatura' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Compras dos cartões conectados no período filtrado. Ficam separadas das
 * movimentações das contas porque não mexem no saldo, só na fatura.
 */
export function CardPurchasesSection({
  matches,
}: {
  matches: (entry: OpenFinanceBillEntry, card: OpenFinanceCard) => boolean;
}) {
  const { cards, error } = useOpenFinanceCardBills();
  const { colors } = useAppTheme();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (error && cards.length === 0) {
    return (
      <AppText variant="label" tone="secondary" style={{ marginBottom: space.section }}>
        Não foi possível carregar as compras dos cartões conectados.
      </AppText>
    );
  }

  const purchases: Purchase[] = cards
    .flatMap((card) => (card.purchases ?? []).map((entry) => ({ entry, card })))
    .filter(({ entry, card }) => matches(entry, card))
    .sort((a, b) => (b.entry.date ?? '').localeCompare(a.entry.date ?? ''));

  if (purchases.length === 0) return null;

  return (
    <Section title="Compras no cartão">
      <ListSurface>
        {purchases.map((purchase, index) => {
          const { entry, card } = purchase;
          const title = formatDescriptionForDisplay(entry.description || 'Lançamento do cartão');
          const canTrack = entry.subscriptionEligible === true;
          const expanded = expandedId === entry.id;
          return (
            <View key={`${card.id}-${entry.id}`}>
              <TransactionRow
                first={index === 0}
                title={title}
                detail={purchaseDetail(purchase)}
                amount={entry.amount ?? 0}
                currency={entry.currency ?? card.currency ?? 'BRL'}
                type={entry.direction === 'CREDIT' ? 'INCOME' : 'EXPENSE'}
                iconName={ICONS.card}
                onPress={canTrack ? () => setExpandedId(expanded ? null : entry.id) : undefined}
                accessory={
                  canTrack ? (
                    <SymbolView name={expanded ? ICONS.collapse : ICONS.expand} size={16} tintColor={colors.textSecondary} />
                  ) : undefined
                }
              />
              {expanded ? (
                <View style={{ paddingLeft: 64, paddingRight: space.lg, paddingBottom: space.md, gap: space.sm }}>
                  <AppText variant="label" tone="secondary">
                    Parece uma cobrança que se repete. Adicione aos fixos para ver nos próximos vencimentos.
                  </AppText>
                  <TrackSubscriptionButton charge={{ source: 'CARD', cardId: card.id, chargeId: entry.id }} description={title} />
                </View>
              ) : null}
            </View>
          );
        })}
      </ListSurface>
      <AppText variant="label" tone="secondary" style={{ marginTop: space.sm }}>
        Contam como despesa no mês de cada parcela. O pagamento da fatura não conta de novo.
      </AppText>
    </Section>
  );
}
