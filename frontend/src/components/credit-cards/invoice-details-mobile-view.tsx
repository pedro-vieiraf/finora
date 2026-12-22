import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MobileInvoicePaymentModal } from '@/components/credit-cards/mobile-invoice-payment-modal';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import {
  capitalize,
  EmptyState,
  formatAmount,
  icon,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  PrimaryButton,
  RowIcon,
  Section,
  Tag,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useInvoiceDetails } from '@/hooks/use-invoice-details';
import {
  findPurchaseInstallment,
  formatDateKey,
  formatInstallmentPosition,
  formatInvoiceCycle,
  formatMonthYear,
  formatTimestamp,
  getInvoiceHighlight,
  INVOICE_STATUS_LABELS,
  isInvoiceOverdue,
} from '@/utils/credit-cards';
import { isInvoicePayable } from '@/utils/credit-card-payment-form';
import { maskMoney } from '@/utils/privacy';

const PAYMENT_ICON = icon('banknote', 'payments');

function pickParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Fatura no celular: quanto falta pagar, datas, parcelas desta fatura e pagamentos feitos. */
export function InvoiceDetailsMobileView() {
  const router = useRouter();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const params = useLocalSearchParams<{ id?: string | string[]; invoiceId?: string | string[] }>();
  const cardId = pickParam(params.id);
  const invoiceId = pickParam(params.invoiceId);

  const {
    card,
    invoice,
    purchases,
    payments,
    accountNamesById,
    cardsLoading,
    cardsError,
    invoiceLoading,
    invoiceError,
    paymentsLoading,
    paymentsError,
    refreshing,
    hasLoadedOnce,
    refresh,
    applyPaymentResult,
    applyInvoiceSnapshot,
  } = useInvoiceDetails(cardId, invoiceId);

  const [paymentOpen, setPaymentOpen] = useState(false);

  const goBack = () => {
    if (cardId) router.push({ pathname: '/credit-cards/[id]', params: { id: cardId } });
    else router.replace('/credit-cards');
  };

  const topBar = (
    <View style={styles.top}>
      <IconButton name={ICONS.previous} label="Voltar para o cartão" onPress={goBack} />
      <View style={styles.topActions}>
        <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        <IconButton name={ICONS.refresh} label="Atualizar fatura" onPress={() => void refresh()} disabled={refreshing} />
      </View>
    </View>
  );

  if (!card || !invoice) {
    const loading = (!invoice && (cardsLoading || invoiceLoading)) || (!hasLoadedOnce && !invoiceError);
    const missingCard = !card && !cardsLoading;
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.content}>
          {topBar}
          {loading ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando fatura</AppText>
            </View>
          ) : (
            <EmptyState
              title={invoiceError ? 'Não foi possível carregar a fatura' : missingCard ? 'Cartão não encontrado' : 'Fatura não encontrada'}
              text={
                invoiceError ??
                (missingCard ? cardsError ?? 'Ele pode ter sido excluído.' : 'Ela pode ter sido removida.')
              }
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const overdue = isInvoiceOverdue(invoice);
  const highlight = getInvoiceHighlight(invoice);
  const payable = isInvoicePayable(invoice.status);
  const remainingTone = invoice.remainingAmount <= 0 ? 'secondary' : overdue ? 'expense' : 'debt';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        {topBar}

        <AppText variant="title" accessibilityRole="header">{capitalize(formatMonthYear(invoice.dueDate))}</AppText>
        <View style={[styles.inline, styles.subtitle]}>
          <AppText tone="secondary" numberOfLines={1} style={styles.shrink}>{card.name}, {card.issuer}</AppText>
          <Tag label={overdue ? 'vencida' : INVOICE_STATUS_LABELS[invoice.status].toLocaleLowerCase('pt-BR')} dashed={overdue} />
        </View>

        {invoiceError ? (
          <InlineFeedback
            variant="error"
            title="Não foi possível atualizar a fatura"
            message={`${invoiceError} Os dados já carregados continuam aqui.`}
            style={styles.feedback}
          />
        ) : null}

        <View style={styles.hero}>
          <AppText tone="secondary">Falta pagar</AppText>
          <View style={styles.balanceRow}>
            {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText variant="display" tone={remainingTone} numeric accessibilityLabel={`Falta pagar ${money(invoice.remainingAmount)}`}>
              {hidden ? show('') : formatAmount(invoice.remainingAmount)}
            </AppText>
          </View>
          {highlight ? (
            <AppText variant="labelStrong" tone={highlight.kind === 'overdue' ? 'expense' : 'secondary'}>{highlight.label}</AppText>
          ) : null}
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            { label: 'Total', value: show(money(invoice.totalAmount)), tone: 'default' },
            { label: 'Pago', value: show(money(invoice.paidAmount)), tone: invoice.paidAmount > 0 ? 'income' : 'default' },
          ]}
        />
        <MonthFigures
          framed={false}
          figures={[
            { label: 'Fecha em', value: formatDateKey(invoice.closingDate), tone: 'default' },
            { label: 'Vence em', value: formatDateKey(invoice.dueDate), tone: overdue ? 'expense' : 'default' },
          ]}
        />
        <AppText variant="label" tone="secondary" style={styles.note}>Compras de {formatInvoiceCycle(invoice)}.</AppText>

        {payable ? (
          <View style={styles.payment}>
            <PrimaryButton label="Pagar fatura" iconName={PAYMENT_ICON} onPress={() => setPaymentOpen(true)} />
            <AppText variant="label" tone="secondary" style={styles.shrink}>O valor sai da conta que você escolher.</AppText>
          </View>
        ) : invoice.status === 'OPEN' ? (
          <AppText variant="label" tone="secondary" style={styles.payment}>
            O pagamento fica disponível quando a fatura fechar.
          </AppText>
        ) : null}

        <Section title="Parcelas desta fatura" aside={<AppText variant="label" tone="secondary" numeric>{purchases.length}</AppText>}>
          {invoiceError ? (
            <InlineFeedback variant="warning" message="Não foi possível confirmar as compras desta fatura." style={styles.feedback} />
          ) : null}
          {invoiceLoading && purchases.length === 0 ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : purchases.length === 0 ? (
            invoiceError ? null : <EmptyState text="Nenhuma compra nesta fatura." />
          ) : (
            <ListSurface>
              {purchases.map((purchase, index) => {
                const installment = findPurchaseInstallment(purchase, invoice.id);
                const cancelled = purchase.status === 'CANCELLED';
                return (
                  <Pressable
                    key={purchase.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver compra ${purchase.description}`}
                    onPress={() =>
                      cardId &&
                      router.push({ pathname: '/credit-cards/[id]/purchases/[purchaseId]', params: { id: cardId, purchaseId: purchase.id } })
                    }
                    style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, cancelled && styles.inactive, pressed && styles.pressed]}
                  >
                    <RowIcon name={ICONS.card} />
                    <View style={styles.rowText}>
                      <View style={styles.inline}>
                        <AppText
                          variant="bodyMedium"
                          numberOfLines={1}
                          style={[styles.shrink, cancelled && styles.strike]}
                        >
                          {purchase.description}
                        </AppText>
                        {cancelled ? <Tag label="cancelada" dashed /> : null}
                      </View>
                      <AppText variant="label" tone="secondary" numberOfLines={1}>
                        {formatDateKey(purchase.purchaseDate)},{' '}
                        {installment ? formatInstallmentPosition(installment.number, purchase.installmentCount) : 'parcela não identificada'}
                      </AppText>
                    </View>
                    <AppText variant="bodyStrong" tone={cancelled ? 'secondary' : 'default'} numeric>
                      {installment ? show(money(installment.amount)) : '—'}
                    </AppText>
                  </Pressable>
                );
              })}
            </ListSurface>
          )}
        </Section>

        <Section title="Pagamentos" aside={<AppText variant="label" tone="secondary" numeric>{payments.length}</AppText>}>
          {paymentsError ? (
            <EmptyState
              title="Não foi possível carregar os pagamentos"
              text={paymentsError}
              action={
                <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={refreshing} style={styles.link}>
                  <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
                </Pressable>
              }
            />
          ) : paymentsLoading && payments.length === 0 ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : payments.length === 0 ? (
            <EmptyState text="Nenhum pagamento registrado nesta fatura." />
          ) : (
            <ListSurface>
              {payments.map((payment, index) => (
                <View key={payment.id} style={[styles.row, index > 0 && styles.rowBorder]}>
                  <RowIcon name={PAYMENT_ICON} />
                  <View style={styles.rowText}>
                    <AppText variant="bodyMedium" numberOfLines={1}>
                      {accountNamesById.get(payment.accountId) ?? 'Conta não identificada'}
                    </AppText>
                    <AppText variant="label" tone="secondary">{formatTimestamp(payment.paidAt)}</AppText>
                  </View>
                  <AppText variant="bodyStrong" numeric>{show(money(payment.amount))}</AppText>
                </View>
              ))}
            </ListSurface>
          )}
        </Section>

        <AppText variant="label" tone="secondary">
          As compras no cartão não mexem no saldo da conta. O saldo só diminui quando você registra o pagamento da fatura.
        </AppText>
      </ScrollView>

      {paymentOpen ? (
        <MobileInvoicePaymentModal
          cardId={card.id}
          cardName={card.name}
          invoice={invoice}
          onClose={() => setPaymentOpen(false)}
          onConfirmed={applyPaymentResult}
          onInvoiceUpdated={applyInvoiceSnapshot}
        />
      ) : null}
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: space.page },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: -space.sm,
      marginBottom: space.md,
    },
    topActions: { flexDirection: 'row', alignItems: 'center' },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    subtitle: { marginTop: space.xs },
    feedback: { marginTop: space.lg, marginBottom: space.md },
    hero: { marginTop: space.xl, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    figures: { marginTop: space.lg },
    note: { marginTop: space.sm, marginBottom: space.xl },
    payment: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xxl },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.lg },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    strike: { textDecorationLine: 'line-through' },
    inactive: { opacity: 0.75 },
    pressed: { opacity: 0.7 },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
  });
}
