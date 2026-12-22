import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TrackSubscriptionButton } from '@/components/recurrences/track-subscription-button';
import { AppText } from '@/components/ui/app-text';
import { ICONS, RowIcon, Tag } from '@/components/ui/finance';
import { radius, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import type {
  OpenFinanceBill,
  OpenFinanceBillEntry,
  OpenFinanceCard,
} from '@/services/open-finance-card-bills-api';
import { formatDateKey, formatMonthYear } from '@/utils/credit-cards';
import { describeNextConnectedBill } from '@/utils/open-finance-card-bills';
import { maskMoney } from '@/utils/privacy';

type Styles = ReturnType<typeof makeStyles>;

function formatAmount(amount: number | null, currency: string | null, hidden: boolean) {
  if (amount == null || !currency) return 'Valor indisponível';

  return maskMoney(
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(amount),
    hidden,
  );
}

function BillRow({ bill, cardId, hidden, styles }: {
  bill: OpenFinanceBill;
  cardId: string;
  hidden: boolean;
  styles: Styles;
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useAppTheme();
  const date = formatDateKey(bill.dueDate);

  return (
    <View style={styles.bill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Fatura com vencimento em ${date}`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.grow}>
          <AppText variant="bodyMedium">Vence em {date}</AppText>
          <AppText variant="label" tone="secondary">{expanded ? 'Ocultar detalhes' : 'Ver pagamentos e lançamentos'}</AppText>
        </View>
        <AppText variant="bodyStrong" tone="debt" numeric>{formatAmount(bill.total, bill.currency, hidden)}</AppText>
        <SymbolView name={expanded ? ICONS.collapse : ICONS.expand} size={16} tintColor={colors.textSecondary} />
      </Pressable>

      {expanded ? (
        <View style={styles.details}>
          {bill.closingDate ? (
            <AppText variant="label" tone="secondary">Fechou em {formatDateKey(bill.closingDate)}</AppText>
          ) : null}

          <AppText variant="labelStrong" style={styles.detailTitle}>Pagamentos informados</AppText>
          {bill.payments.length === 0 ? (
            <AppText variant="label" tone="secondary">Nenhum pagamento informado pelo banco.</AppText>
          ) : bill.payments.map((payment) => (
            <View key={payment.id} style={styles.detailRow}>
              <AppText variant="label" style={styles.grow}>
                {payment.date ? formatDateKey(payment.date) : 'Data indisponível'}
              </AppText>
              <AppText variant="label" numeric>
                {formatAmount(payment.amount, payment.currency ?? bill.currency, hidden)}
              </AppText>
            </View>
          ))}

          <AppText variant="labelStrong" style={styles.detailTitle}>Lançamentos da fatura</AppText>
          {bill.entries.length === 0 ? (
            <AppText variant="label" tone="secondary">
              O banco não enviou lançamentos desta fatura no período.
            </AppText>
          ) : (
            <CardPurchases entries={bill.entries} cardId={cardId} currency={bill.currency} hidden={hidden} styles={styles} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function CardPurchases({ entries, cardId, currency, hidden, styles }: {
  entries: OpenFinanceBillEntry[];
  cardId: string;
  currency: string | null;
  hidden: boolean;
  styles: Styles;
}) {
  const [selectedCharge, setSelectedCharge] = useState<string | null>(null);
  const { colors } = useAppTheme();
  return <>{entries.map((entry) => {
    const description = entry.description || 'Lançamento do cartão';
    const canRegister = entry.subscriptionEligible === true;
    const expandedCharge = selectedCharge === entry.id;
    const amount = formatAmount(entry.amount, entry.currency ?? currency, hidden);
    const row = (
      <>
        <View style={styles.grow}>
          <AppText variant="bodyMedium" numberOfLines={2}>{description}</AppText>
          <AppText variant="label" tone="secondary">
            {[
              entry.date ? formatDateKey(entry.date.slice(0, 10)) : null,
              entry.direction === 'CREDIT' ? 'Crédito na fatura' : entry.direction === 'DEBIT' ? 'Cobrança no cartão' : null,
              entry.installmentNumber && entry.totalInstallments
                ? `parcela ${entry.installmentNumber}/${entry.totalInstallments}` : null,
            ].filter(Boolean).join(', ')}
          </AppText>
        </View>
        <AppText variant="bodyMedium" tone={entry.direction === 'CREDIT' ? 'income' : 'default'} numeric>{amount}</AppText>
      </>
    );

    return (
      <View key={entry.id} style={styles.charge}>
        {canRegister ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Detalhes de ${description}, ${amount}`}
            accessibilityState={{ expanded: expandedCharge }}
            onPress={() => setSelectedCharge(expandedCharge ? null : entry.id)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {row}
            <SymbolView name={expandedCharge ? ICONS.collapse : ICONS.expand} size={16} tintColor={colors.textSecondary} />
          </Pressable>
        ) : <View style={styles.row}>{row}</View>}
        {canRegister && expandedCharge ? (
          <View style={styles.chargeAction}>
            <TrackSubscriptionButton
              charge={{ source: 'CARD', cardId, chargeId: entry.id }}
              description={description}
            />
          </View>
        ) : null}
      </View>
    );
  })}</>;
}

/** Cartão conectado pelo Open Finance: próximo ciclo, compras sem fatura e faturas do banco. */
export function OpenFinanceCardItem({
  card,
  desktop = false,
  dashboard = false,
}: {
  card: OpenFinanceCard;
  desktop?: boolean;
  dashboard?: boolean;
}) {
  const { hidden } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const billedIds = new Set(card.bills.flatMap((bill) => bill.entries.map((entry) => entry.id)));
  const openPurchases = (card.purchases ?? []).filter((entry) => !billedIds.has(entry.id));

  return (
    <View style={[styles.card, desktop && !dashboard && styles.desktopCard]}>
      <View style={styles.heading}>
        <RowIcon name={ICONS.card} />
        <AppText variant="heading" numberOfLines={1} style={styles.grow}>{card.bankName}</AppText>
        <Tag label="Open Finance" />
      </View>
      <OpenBalance card={card} hidden={hidden} dashboard={dashboard} styles={styles} />
      {!dashboard ? (
        <View style={styles.section}>
          <AppText variant="labelStrong" tone="secondary">Compras sem fatura emitida</AppText>
          {openPurchases.length > 0 ? (
            <CardPurchases entries={openPurchases} cardId={card.id} currency={card.currency} hidden={hidden} styles={styles} />
          ) : (
            <AppText variant="label" tone="secondary">Nenhuma compra sem fatura até agora.</AppText>
          )}
        </View>
      ) : null}
      {dashboard ? null : card.bills.length === 0 ? (
        <AppText variant="label" tone="secondary" style={styles.section}>Nenhuma fatura disponível no período.</AppText>
      ) : (
        <View style={styles.section}>
          <AppText variant="labelStrong" tone="secondary">Faturas</AppText>
          {card.bills.map((bill) => (
            <BillRow key={bill.id} bill={bill} cardId={card.id} hidden={hidden} styles={styles} />
          ))}
        </View>
      )}
    </View>
  );
}

function OpenBalance({ card, hidden, dashboard, styles }: {
  card: OpenFinanceCard;
  hidden: boolean;
  dashboard: boolean;
  styles: Styles;
}) {
  const { dueDate, forecast, month } = describeNextConnectedBill(card);
  return (
    <View style={styles.balance}>
      <AppText variant="label" tone="secondary">
        {dueDate
          ? `Próxima fatura, vence em ${formatDateKey(dueDate)}`
          : month
            ? `Próximo ciclo, ${formatMonthYear(`${month}-01`)}`
            : 'Próximo vencimento não informado'}
      </AppText>
      {forecast ? (
        <View style={styles.detailRow}>
          <AppText variant="amount" tone="debt" numeric>{formatAmount(forecast.total, forecast.currency, hidden)}</AppText>
          {forecast.estimated ? <Tag label="estimativa" dashed /> : null}
        </View>
      ) : (
        <AppText variant="label" tone="secondary">O banco ainda não informou valores para este ciclo.</AppText>
      )}
      {!dashboard && card.openBalance != null ? (
        <AppText variant="label" tone="secondary" numeric>
          Saldo total em aberto: {formatAmount(card.openBalance, card.currency, hidden)}
        </AppText>
      ) : null}
    </View>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.lg,
      borderWidth: 1,
      padding: space.lg,
      gap: space.md,
    },
    desktopCard: { flexGrow: 1, flexBasis: 320, maxWidth: 460 },
    heading: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    grow: { flex: 1, minWidth: 0 },
    balance: { gap: space.xs },
    section: { gap: space.xs, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border },
    bill: { borderTopWidth: 1, borderTopColor: colors.border },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.sm },
    pressed: { opacity: 0.7 },
    details: { gap: space.xs, paddingBottom: space.md },
    detailTitle: { marginTop: space.sm },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    charge: { borderTopWidth: 1, borderTopColor: colors.border },
    chargeAction: { marginBottom: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  });
}
