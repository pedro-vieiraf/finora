import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardChargeRow } from '@/components/credit-cards/card-charge-row';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import {
  dayHeading,
  EmptyState,
  formatMonthTitle,
  icon,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  parseDateKey,
  RowIcon,
  Section,
  Tag,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useCardSpending } from '@/hooks/use-card-spending';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import type { OpenFinanceBillEntry } from '@/services/open-finance-card-bills-api';
import { groupEntriesByDay } from '@/utils/card-spending';
import { formatDateKey, toDateKey } from '@/utils/credit-cards';
import { formatDescriptionForDisplay } from '@/utils/display-text';
import { CONNECTED_BILL_STATUS_LABELS } from '@/utils/open-finance-card-bills';
import { maskMoney } from '@/utils/privacy';

// Seta diferente da de trocar de fatura, logo abaixo.
const BACK_ICON = icon('arrow.left', 'arrow_back');
const PAYMENT_ICON = icon('banknote', 'payments');

/** Fatura de um cartão conectado: total, situação, datas e lançamentos por dia. */
export function ConnectedBillView({ desktop }: { desktop: boolean }) {
  const router = useRouter();
  const { cardId, billId } = useLocalSearchParams<{ cardId: string; billId: string }>();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { transactions, loading: transactionsLoading, refreshTransactions } = useOperationalTransactions();
  const { bills, cardsLoading, cardsError, refreshCards } = useCardSpending(transactions);
  const [refreshing, setRefreshing] = useState(false);

  // A API entrega da mais nova para a mais antiga.
  const cardBills = bills.filter(({ card }) => card.id === cardId);
  const index = cardBills.findIndex(({ bill }) => bill.id === billId);
  const current = cardBills[index];

  const refresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([refreshCards(), refreshTransactions({ silent: true })]);
    setRefreshing(false);
  };

  const openBill = (target: number) => router.setParams({ billId: cardBills[target].bill.id });

  const topBar = (
    <View style={styles.top}>
      <IconButton
        name={BACK_ICON}
        label="Voltar"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/credit-cards'))}
      />
      <View style={styles.inline}>
        {desktop ? null : (
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        )}
        <IconButton name={ICONS.refresh} label="Atualizar fatura" onPress={() => void refresh()} disabled={refreshing} />
      </View>
    </View>
  );

  let body;
  if (!current) {
    body = cardsLoading ? (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando fatura</AppText>
      </View>
    ) : (
      <EmptyState
        title={cardsError ? 'Não foi possível carregar a fatura' : 'Fatura não encontrada'}
        text={cardsError ? 'Toque em atualizar para tentar de novo.' : 'O banco pode ter deixado de enviá-la.'}
      />
    );
  } else {
    const { card, bill, payments, remaining } = current;
    // O extrato pode confirmar o pagamento; antes dele, a situação ainda não é certa.
    const status = transactionsLoading && transactions.length === 0 ? null : current.status;
    const currency = bill.currency ?? card.currency ?? 'BRL';

    body = (
      <>
        <View style={styles.month}>
          <IconButton name={ICONS.previous} label="Fatura anterior" onPress={() => openBill(index + 1)} disabled={index === cardBills.length - 1} />
          <AppText variant="title" accessibilityRole="header" style={styles.shrink}>{formatMonthTitle(parseDateKey(bill.dueDate))}</AppText>
          <IconButton name={ICONS.next} label="Próxima fatura" onPress={() => openBill(index - 1)} disabled={index === 0} />
        </View>
        <View style={[styles.inline, styles.wrap]}>
          <AppText tone="secondary">Fatura {card.bankName}</AppText>
          {status ? <Tag label={CONNECTED_BILL_STATUS_LABELS[status]} dashed={status === 'unconfirmed'} /> : null}
        </View>

        {cardsError ? (
          <InlineFeedback variant="warning" message="Não foi possível atualizar a fatura. Os últimos dados continuam aqui." style={styles.feedback} />
        ) : null}

        <View style={styles.hero}>
          <AppText tone="secondary">Total da fatura</AppText>
          <AppText variant="display" numeric>
            {bill.total === null ? 'Não informado' : show(money(bill.total, currency))}
          </AppText>
          {status === 'closed' && payments.length > 0 ? (
            <AppText variant="labelStrong" tone="debt">Falta pagar {show(money(remaining, currency))}</AppText>
          ) : null}
          {status === 'unconfirmed' ? (
            <AppText variant="label" tone="secondary">
              Esta fatura venceu, mas o banco não informou o pagamento completo e ele não apareceu no extrato.
            </AppText>
          ) : null}
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            ...(bill.closingDate ? [{
              label: bill.closingDate > toDateKey(new Date()) ? 'Fecha em' : 'Fechou em',
              value: formatDateKey(bill.closingDate),
              tone: 'default' as const,
            }] : []),
            { label: bill.dueDate < toDateKey(new Date()) ? 'Venceu em' : 'Vence em', value: formatDateKey(bill.dueDate), tone: 'default' },
          ]}
        />

        {payments.length > 0 ? (
          <Section title="Pagamentos">
            <ListSurface>
              {payments.map((payment, position) => (
                <View key={payment.id} style={[styles.row, position > 0 && styles.rowBorder]}>
                  <RowIcon name={PAYMENT_ICON} />
                  <AppText variant="bodyMedium" style={styles.grow}>{payment.date ? formatDateKey(payment.date) : ''}</AppText>
                  <AppText variant="bodyStrong" numeric>
                    {payment.amount === null ? 'Não informado' : show(money(payment.amount, payment.currency ?? currency))}
                  </AppText>
                </View>
              ))}
            </ListSurface>
          </Section>
        ) : null}

        <Section title="Lançamentos" aside={<AppText variant="label" tone="secondary" numeric>{bill.entries.length}</AppText>}>
          {bill.entries.length === 0 ? (
            <EmptyState text="O banco não enviou os lançamentos desta fatura." />
          ) : groupEntriesByDay(bill.entries).map((group) => (
            <View key={group.date} style={styles.group}>
              <AppText variant="labelStrong" tone="secondary" style={styles.groupHeading}>
                {group.date ? dayHeading(parseDateKey(group.date)) : 'Data não informada'}
              </AppText>
              <ListSurface>
                {group.entries.map((entry, position) => (
                  <CardChargeRow
                    key={entry.id}
                    first={position === 0}
                    cardId={card.id}
                    chargeId={entry.id}
                    canTrack={entry.subscriptionEligible === true}
                    title={formatDescriptionForDisplay(entry.description) || 'Lançamento do cartão'}
                    detail={describeEntry(entry)}
                    amount={signedAmount(entry)}
                    currency={entry.currency ?? currency}
                  />
                ))}
              </ListSurface>
            </View>
          ))}
        </Section>
      </>
    );
  }

  const content = (
    <ScrollView
      contentContainerStyle={desktop ? styles.desktopContent : styles.content}
      refreshControl={desktop ? undefined : (
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />
      )}
    >
      {topBar}
      {body}
    </ScrollView>
  );

  return desktop
    ? <View style={styles.screen}>{content}</View>
    : <SafeAreaView style={styles.screen} edges={['top']}>{content}</SafeAreaView>;
}

/** Compra positiva e crédito negativo, qualquer que seja o sinal enviado pelo banco. */
function signedAmount({ amount, direction }: OpenFinanceBillEntry) {
  if (amount === null || direction === null) return amount ?? 0;
  return direction === 'CREDIT' ? -Math.abs(amount) : Math.abs(amount);
}

function describeEntry(entry: OpenFinanceBillEntry) {
  if (entry.amount === null) return 'Valor não informado';
  if (entry.installmentNumber && entry.totalInstallments && entry.totalInstallments > 1) {
    return `parcela ${entry.installmentNumber}/${entry.totalInstallments}`;
  }
  return signedAmount(entry) < 0 ? 'Crédito na fatura' : 'Cobrança no cartão';
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: space.page },
    desktopContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: layout.desktopPadding, paddingBottom: 64 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -space.sm, marginBottom: space.md },
    month: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginLeft: -space.sm },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    wrap: { flexWrap: 'wrap', marginTop: space.xs },
    shrink: { flexShrink: 1 },
    grow: { flex: 1, minWidth: 0 },
    feedback: { marginTop: space.lg },
    hero: { marginTop: space.xl, gap: space.xs },
    figures: { marginTop: space.lg, marginBottom: space.xxl },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.lg },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    group: { marginBottom: space.lg },
    groupHeading: { marginBottom: space.sm },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
  });
}
