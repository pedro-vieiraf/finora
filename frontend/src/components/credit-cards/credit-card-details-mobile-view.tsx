import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreditCardUsageBar } from '@/components/credit-cards/credit-card-usage-bar';
import { MobileCreditCardPurchaseFormModal } from '@/components/credit-cards/mobile-credit-card-purchase-form-modal';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import {
  capitalize,
  EmptyState,
  formatAmount,
  formatShortDate,
  icon,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  parseDateKey,
  PrimaryButton,
  RowIcon,
  Section,
  Tag,
  transactionIcon,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useCreditCardDetails } from '@/hooks/use-credit-card-details';
import type { CreditCardInvoice } from '@/services/credit-card-invoices-api';
import {
  formatMonthYear,
  getCommittedLimit,
  getInvoiceHighlight,
  getUsageRatio,
  INVOICE_STATUS_LABELS,
  isInvoiceOverdue,
} from '@/utils/credit-cards';
import { maskMoney } from '@/utils/privacy';

const INVOICE_ICON = icon('doc.text', 'receipt_long');

/** Cartão no celular: limite, faturas e compras. */
export function CreditCardDetailsMobileView() {
  const router = useRouter();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    card,
    invoices,
    highlightedInvoice,
    purchases,
    categoriesById,
    loading,
    error,
    invoicesError,
    purchasesLoading,
    purchasesError,
    refreshing,
    hasLoadedOnce,
    refresh,
    reloadPurchases,
  } = useCreditCardDetails(id);
  const [purchaseFormOpen, setPurchaseFormOpen] = useState(false);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/credit-cards'));
  const back = <IconButton name={ICONS.previous} label="Voltar para cartões" onPress={goBack} />;

  if (!card) {
    const loadingCard = loading || !hasLoadedOnce;
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.content}>
          <View style={styles.top}>{back}</View>
          {loadingCard ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando cartão</AppText>
            </View>
          ) : (
            <EmptyState
              title={error ? 'Não foi possível carregar o cartão' : 'Cartão não encontrado'}
              text={error ?? 'Ele pode ter sido excluído ou não estar mais disponível.'}
              action={
                <View style={styles.emptyActions}>
                  {error ? (
                    <PrimaryButton label="Tentar de novo" iconName={ICONS.refresh} onPress={() => void refresh()} />
                  ) : (
                    <PrimaryButton label="Voltar para cartões" iconName={ICONS.previous} onPress={goBack} />
                  )}
                </View>
              }
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const active = card.status === 'ACTIVE';
  const ratio = getUsageRatio(card);

  let invoiceList;
  if (loading && invoices.length === 0) {
    invoiceList = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando faturas</AppText>
      </View>
    );
  } else if (invoices.length === 0) {
    invoiceList = <EmptyState text="As faturas aparecem aqui quando houver compras neste cartão." />;
  } else {
    invoiceList = (
      <ListSurface>
        {invoices.map((invoice, index) => (
          <InvoiceRow
            key={invoice.id}
            invoice={invoice}
            highlighted={highlightedInvoice?.id === invoice.id}
            first={index === 0}
            show={show}
            styles={styles}
            onPress={() =>
              router.push({
                pathname: '/credit-cards/[id]/invoices/[invoiceId]',
                params: { id: invoice.cardId, invoiceId: invoice.id },
              })
            }
          />
        ))}
      </ListSurface>
    );
  }

  let purchaseList;
  if (purchasesLoading && purchases.length === 0) {
    purchaseList = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando compras</AppText>
      </View>
    );
  } else if (purchases.length === 0) {
    purchaseList = <EmptyState text="As compras feitas neste cartão aparecem aqui." />;
  } else {
    purchaseList = (
      <ListSurface>
        {purchases.map((purchase, index) => {
          const cancelled = purchase.status === 'CANCELLED';
          const category = (purchase.categoryId && categoriesById.get(purchase.categoryId)) || 'Sem categoria';
          const categoryIcon = transactionIcon('EXPENSE', category);
          return (
            <Pressable
              key={purchase.id}
              accessibilityRole="button"
              accessibilityLabel={`${purchase.description}, ${show(money(purchase.totalAmount, purchase.currency))}`}
              onPress={() =>
                router.push({
                  pathname: '/credit-cards/[id]/purchases/[purchaseId]',
                  params: { id: purchase.cardId, purchaseId: purchase.id },
                })
              }
              style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, pressed && styles.pressed]}
            >
              <RowIcon name={categoryIcon === ICONS.expense ? ICONS.card : categoryIcon} />
              <View style={styles.rowText}>
                <View style={styles.inline}>
                  <AppText
                    variant="bodyMedium"
                    tone={cancelled ? 'secondary' : 'default'}
                    numberOfLines={1}
                    style={[styles.shrink, cancelled && styles.strike]}
                  >
                    {purchase.description}
                  </AppText>
                  {cancelled ? <Tag label="cancelada" dashed /> : null}
                </View>
                <AppText variant="label" tone="secondary" numberOfLines={1}>
                  {formatShortDate(parseDateKey(purchase.purchaseDate))}, {purchase.installmentCount > 1 ? `em ${purchase.installmentCount}x` : 'à vista'}, {category}
                </AppText>
              </View>
              <AppText variant="bodyStrong" tone={cancelled ? 'secondary' : 'default'} numeric style={cancelled && styles.strike}>
                {show(money(purchase.totalAmount, purchase.currency))}
              </AppText>
            </Pressable>
          );
        })}
      </ListSurface>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          {back}
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        </View>

        <View style={styles.heading}>
          <View style={styles.inline}>
            <AppText variant="title" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>{card.name}</AppText>
            {!active ? <Tag label={card.status === 'DELETED' ? 'excluído' : 'inativo'} dashed /> : null}
          </View>
          <AppText tone="secondary">
            {card.issuer}, fecha dia {card.closingDay} e vence dia {card.dueDay}
          </AppText>
        </View>

        {error ? (
          <InlineFeedback variant="error" title="Não foi possível atualizar o cartão" message={error} style={styles.feedback} />
        ) : invoicesError ? (
          <InlineFeedback
            variant="warning"
            title="Faturas desatualizadas"
            message={`${invoicesError} Os dados já carregados continuam disponíveis.`}
            style={styles.feedback}
          />
        ) : null}

        <View style={styles.hero}>
          <AppText tone="secondary">Limite disponível</AppText>
          <View style={styles.balanceRow}>
            {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText variant="display" numeric accessibilityLabel={`Limite disponível ${money(card.availableLimit)}`}>
              {hidden ? show('') : formatAmount(card.availableLimit)}
            </AppText>
          </View>
          <View style={styles.usage}>
            <CreditCardUsageBar ratio={ratio} />
            <AppText variant="label" tone="secondary" numeric>{Math.round(ratio * 100)}% do limite em uso</AppText>
          </View>
          <MonthFigures
            style={styles.figures}
            figures={[
              { label: 'Comprometido', value: show(money(getCommittedLimit(card), card.currency)), tone: 'default' },
              { label: 'Limite total', value: show(money(card.creditLimit, card.currency)), tone: 'default' },
            ]}
          />
        </View>

        <Section title="Faturas" aside={<AppText variant="label" tone="secondary">da mais antiga à mais recente</AppText>}>
          {invoiceList}
        </Section>

        <Section title="Compras" action={active ? { label: 'Nova compra', onPress: () => setPurchaseFormOpen(true) } : undefined}>
          {!active ? (
            <AppText variant="label" tone="secondary" style={styles.note}>Reative o cartão para registrar compras novas.</AppText>
          ) : null}
          {purchasesError ? (
            <View style={styles.note}>
              <InlineFeedback variant="error" title="Não foi possível carregar as compras" message={purchasesError} />
              <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={refreshing} style={styles.link}>
                <AppText variant="labelStrong" tone="primary">{refreshing ? 'Atualizando' : 'Tentar de novo'}</AppText>
              </Pressable>
            </View>
          ) : null}
          {purchaseList}
        </Section>

        <AppText variant="label" tone="secondary">
          Compras no cartão não mexem no saldo da conta. Ele só diminui quando você paga a fatura.
        </AppText>
      </ScrollView>

      {purchaseFormOpen ? (
        <MobileCreditCardPurchaseFormModal card={card} onClose={() => setPurchaseFormOpen(false)} onCreated={reloadPurchases} />
      ) : null}
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof makeStyles>;

/** Fatura: mês de vencimento, situação e o quanto ainda falta pagar. */
function InvoiceRow({
  invoice,
  highlighted,
  first,
  show,
  styles,
  onPress,
}: {
  invoice: CreditCardInvoice;
  highlighted: boolean;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  onPress: () => void;
}) {
  const overdue = isInvoiceOverdue(invoice);
  const highlight = highlighted ? getInvoiceHighlight(invoice) : null;
  const paid = invoice.status === 'PAID';
  const month = capitalize(formatMonthYear(invoice.dueDate));
  const amount = paid ? invoice.totalAmount : invoice.remainingAmount;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Fatura de ${month}, ${show(money(amount, invoice.currency))}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.rowBorder, pressed && styles.pressed]}
    >
      <RowIcon name={INVOICE_ICON} />
      <View style={styles.rowText}>
        <View style={styles.inline}>
          <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{month}</AppText>
          {highlight?.kind === 'current' ? <Tag label="atual" /> : null}
        </View>
        <AppText variant="label" tone={overdue ? 'expense' : 'secondary'} numberOfLines={1}>
          {overdue ? 'Vencida' : INVOICE_STATUS_LABELS[invoice.status]}, vence {formatShortDate(parseDateKey(invoice.dueDate))}
        </AppText>
      </View>
      <View style={styles.amount}>
        <AppText variant="bodyStrong" tone={paid ? 'secondary' : overdue ? 'expense' : 'debt'} numeric>
          {show(money(amount, invoice.currency))}
        </AppText>
        {!paid && invoice.paidAmount > 0 ? (
          <AppText variant="caption" tone="secondary" numeric>de {show(money(invoice.totalAmount, invoice.currency))}</AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: space.page * 2 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -space.sm },
    heading: { marginTop: space.md, gap: space.xs },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    feedback: { marginTop: space.lg },
    hero: { marginTop: space.xxl, marginBottom: space.section, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    usage: { marginTop: space.sm, gap: space.xs },
    figures: { marginTop: space.md },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    emptyActions: { marginTop: space.md, alignSelf: 'flex-start' },
    note: { marginBottom: space.md },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingVertical: space.md,
      paddingHorizontal: space.lg,
    },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    amount: { alignItems: 'flex-end' },
    strike: { textDecorationLine: 'line-through' },
    pressed: { opacity: 0.7 },
  });
}
