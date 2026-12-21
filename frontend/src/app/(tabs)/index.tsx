import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { MobileDashboardInvoiceEvolution } from '@/components/dashboard/mobile-dashboard-invoice-evolution';
import { MobileDashboardInvoices } from '@/components/dashboard/mobile-dashboard-invoices';
import { MobileDashboardUpcomingCommitments } from '@/components/dashboard/mobile-dashboard-upcoming-commitments';
import { DesktopDashboard } from '@/components/desktop/dashboard/desktop-dashboard';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { MobileScreenHeader } from '@/components/mobile/mobile-screen-header';
import { TransactionFormModal } from '@/components/transactions/transaction-form-modal';
import { useAccounts, type Account } from '@/contexts/accounts-context';
import { useCreditCards } from '@/contexts/credit-cards-context';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';
import type { Transaction } from '@/contexts/transactions-context';
import { useCardSpending } from '@/hooks/use-card-spending';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import { getCategories, type Category } from '@/services/categories-api';
import { mobileIcons } from '@/constants/mobile-icons';
import { mobileColors, mobileFont, mobileLayout, mobileTouchTarget } from '@/constants/mobile-theme';
import {
  filterTransactionsByMonth,
  getActiveAccounts,
  summarizeTransactions,
  sumAccountBalances,
} from '@/utils/financial-summary';
import { sortTransactionsByTimestampDescending } from '@/utils/transaction-sort';
import { BILL_PAYMENT_LABEL } from '@/utils/card-spending';
import { maskMoney } from '@/utils/privacy';

const COLORS = {
  background: mobileColors.background,
  surface: mobileColors.surface,
  primary: mobileColors.primary,
  primarySoft: mobileColors.primarySoft,
  text: mobileColors.text,
  secondary: mobileColors.textSecondary,
  border: mobileColors.border,
  income: mobileColors.income,
  incomeBackground: mobileColors.incomeSoft,
  expense: mobileColors.expense,
  expenseBackground: mobileColors.expenseSoft,
  transfer: mobileColors.transfer,
  transferBackground: mobileColors.transferSoft,
};

const MONTH_ABBREVIATIONS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
});

const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
});

type TransactionType = Transaction['type'];

function formatCurrency(value: number, currency = 'BRL') {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatAccountType(type: Account['type']) {
  return type === 'CHECKING' ? 'Conta corrente' : 'Poupança';
}

function formatMonth(date: Date) {
  const formatted = monthFormatter.format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function isSameLocalDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function formatTransactionDate(timestamp: string) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const time = timeFormatter.format(date);

  if (isSameLocalDay(date, now)) {
    return `Hoje, ${time}`;
  }

  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );

  if (isSameLocalDay(date, yesterday)) {
    return `Ontem, ${time}`;
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTH_ABBREVIATIONS[date.getMonth()];
  const year =
    date.getFullYear() !== now.getFullYear()
      ? ` ${date.getFullYear()}`
      : '';

  return `${day} ${month}${year}, ${time}`;
}

function getDefaultDescription(type: TransactionType) {
  if (type === 'INCOME') return 'Receita';
  if (type === 'TRANSFER') return 'Transferência';
  return 'Despesa';
}

function getCategoryLabel(
  transaction: Transaction,
  categoriesById: Map<string, string>,
) {
  if (transaction.type === 'TRANSFER') {
    return 'Transferência';
  }

  const categoryName = transaction.categoryId
    ? categoriesById.get(transaction.categoryId)
    : undefined;

  return categoryName ?? 'Sem categoria';
}

function getTransactionPalette(type: TransactionType) {
  if (type === 'INCOME') {
    return {
      color: COLORS.income,
      background: COLORS.incomeBackground,
      icon: mobileIcons.income,
      prefix: '+ ',
    };
  }

  if (type === 'TRANSFER') {
    return {
      color: COLORS.transfer,
      background: COLORS.transferBackground,
      icon: mobileIcons.transfer,
      prefix: '',
    };
  }

  return {
    color: COLORS.expense,
    background: COLORS.expenseBackground,
    icon: mobileIcons.expense,
    prefix: '− ',
  };
}

function MobileDashboardScreen() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const [newTransactionOpen, setNewTransactionOpen] = useState(false);
  const {
    accounts,
    loading: accountsLoading,
    error: accountsError,
    refreshAccounts,
  } = useAccounts();
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refreshTransactions,
  } = useOperationalTransactions();
  const { spendingTransactions, billPaymentIds, cardNotice } = useCardSpending(transactions);
  const { refreshCreditCards } = useCreditCards();
  const { refreshRecurrences } = useRecurrences();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlightRef = useRef(false);

  const { hidden, toggle: togglePrivacy } = usePrivacy();
  const [monthOffset, setMonthOffset] = useState(0);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);

    try {
      const data = await getCategories();

      setCategories(data);
    } catch (error) {
      setCategoriesError(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as categorias.',
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return;
    }

    refreshInFlightRef.current = true;
    setRefreshing(true);

    await Promise.allSettled([
      refreshAccounts(),
      refreshTransactions(),
      refreshCreditCards({ silent: true }),
      refreshRecurrences(),
      loadCategories(),
    ]);

    refreshInFlightRef.current = false;
    setRefreshing(false);
    setHasLoadedOnce(true);
  }, [
    loadCategories,
    refreshAccounts,
    refreshCreditCards,
    refreshRecurrences,
    refreshTransactions,
  ]);

  useFocusEffect(
    useCallback(() => {
      void refreshDashboard();
    }, [refreshDashboard]),
  );

  const selectedMonth = useMemo(() => {
    const now = new Date();

    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const activeAccounts = useMemo(
    () => getActiveAccounts(accounts),
    [accounts],
  );

  const totalBalance = useMemo(
    () => sumAccountBalances(activeAccounts),
    [activeAccounts],
  );

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const monthlyTransactions = useMemo(
    () => filterTransactionsByMonth(spendingTransactions, selectedMonth),
    [selectedMonth, spendingTransactions],
  );

  const summary = useMemo(
    () => summarizeTransactions(monthlyTransactions),
    [monthlyTransactions],
  );

  const recentTransactions = useMemo(
    () =>
      sortTransactionsByTimestampDescending(transactions).slice(0, 5),
    [transactions],
  );

  const isInitialLoading =
    !hasLoadedOnce &&
    (accountsLoading || transactionsLoading || categoriesLoading);

  const errorMessage =
    accountsError ?? transactionsError ?? categoriesError;

  const resultColor =
    summary.result > 0
      ? COLORS.income
      : summary.result < 0
        ? COLORS.expense
        : COLORS.text;

  function changeMonth(offset: number) {
    setMonthOffset((current) => Math.min(current + offset, 0));
  }

  if (isInitialLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.loadingContent}>
          <MobileScreenHeader
            eyebrow="finora"
            title="Dashboard"
          />

          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Carregando seu painel...</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <MobileScreenHeader
          eyebrow="finora"
          title="Dashboard"
          loading={refreshing}
          primaryAction={{
            accessibilityLabel: 'Nova transação',
            onPress: () => {
              if (activeAccounts.length === 0) {
                showToast({
                  variant: 'warning',
                  title: 'Nenhuma conta ativa',
                  message: 'Crie ou reative uma conta antes de registrar uma transação.',
                });
                return;
              }

              setNewTransactionOpen(true);
            },
          }}
        />

        {errorMessage ? (
          <View style={styles.errorBlock}>
            <InlineFeedback
              variant="error"
              title="Não foi possível atualizar"
              message={errorMessage}
            />

            <Pressable
              accessibilityRole="button"
              onPress={() => void refreshDashboard()}
              disabled={refreshing}
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.pressed,
                refreshing && styles.disabled,
              ]}
            >
              <Text style={styles.retryButtonText}>
                {refreshing ? 'Atualizando...' : 'Tentar novamente'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.balanceCard}>
          <View style={styles.balanceHeader}>
            <Text style={styles.balanceLabel}>Saldo total</Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                hidden
                  ? 'Mostrar valores financeiros'
                  : 'Ocultar valores financeiros'
              }
              onPress={togglePrivacy}
              hitSlop={8}
              style={({ pressed }) => [
                styles.balanceToggleButton,
                pressed && styles.balanceTogglePressed,
              ]}
            >
              <SymbolView
                name={
                  hidden
                    ? {
                        ios: 'eye.slash',
                        android: 'visibility_off',
                        web: 'visibility_off',
                      }
                    : { ios: 'eye', android: 'visibility', web: 'visibility' }
                }
                size={20}
                tintColor="#FFFFFF"
              />
            </Pressable>
          </View>

          <Text
            style={styles.balanceValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {maskMoney(formatCurrency(totalBalance), hidden)}
          </Text>

          <View style={styles.balanceFooter}>
            <View style={styles.balanceStatus}>
              <Text style={styles.balanceFooterText}>
                {activeAccounts.length}{' '}
                {activeAccounts.length === 1 ? 'conta ativa' : 'contas ativas'}
              </Text>
            </View>

          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Resumo financeiro</Text>
        </View>

        <View style={styles.monthSelector}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            onPress={() => changeMonth(-1)}
            style={({ pressed }) => [
              styles.monthArrow,
              pressed && styles.monthArrowPressed,
            ]}
          >
            <SymbolView name={mobileIcons.previous} size={22} tintColor={COLORS.primary} />
          </Pressable>

          <Text style={styles.monthLabel}>{formatMonth(selectedMonth)}</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            accessibilityState={{ disabled: monthOffset === 0 }}
            onPress={() => changeMonth(1)}
            disabled={monthOffset === 0}
            style={({ pressed }) => [
              styles.monthArrow,
              pressed && monthOffset !== 0 && styles.monthArrowPressed,
              monthOffset === 0 && styles.disabled,
            ]}
          >
            <SymbolView name={mobileIcons.next} size={22} tintColor={COLORS.primary} />
          </Pressable>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Receitas</Text>
            <Text
              style={[styles.summaryValue, { color: COLORS.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {maskMoney(formatCurrency(summary.income), hidden)}
            </Text>
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Despesas</Text>
            <Text
              style={[styles.summaryValue, { color: COLORS.expense }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {maskMoney(formatCurrency(summary.expense), hidden)}
            </Text>
          </View>
        </View>

        <View style={styles.resultCard}>
          <View style={styles.resultInfo}>
            <Text style={styles.resultLabel}>Resultado do mês</Text>
            <Text style={styles.resultHint}>
              {cardNotice ?? 'Receitas menos despesas, sem transferências'}
            </Text>
          </View>

          <Text
            style={[styles.resultValue, { color: resultColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {maskMoney(formatCurrency(summary.result), hidden)}
          </Text>
        </View>

        <MobileDashboardInvoices />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Minhas contas</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/accounts')}
            style={styles.sectionAction}
          >
            <Text style={styles.sectionLink}>Ver contas</Text>
          </Pressable>
        </View>

        {activeAccounts.length > 0 ? (
          <View style={styles.listCard}>
            {activeAccounts.map((account, index) => (
              <Pressable
                key={account.id}
                accessibilityRole="button"
                accessibilityLabel={`Ver extrato de ${account.name}`}
                onPress={() => router.push({ pathname: '/accounts/[id]', params: { id: account.id } })}
                style={({ pressed }) => [
                  styles.accountRow,
                  pressed && styles.pressed,
                  index < activeAccounts.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.accountIcon}>
                  <SymbolView
                    name={account.type === 'CHECKING' ? mobileIcons.bank : mobileIcons.savings}
                    size={19}
                    tintColor={COLORS.primary}
                  />
                </View>

                <View style={styles.accountInfo}>
                  <Text style={styles.accountName} numberOfLines={1}>
                    {account.name}
                  </Text>
                  <Text style={styles.accountType}>
                    {formatAccountType(account.type)}
                  </Text>
                </View>

                <Text
                  style={styles.accountBalance}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {maskMoney(formatCurrency(account.balance), hidden)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nenhuma conta ativa</Text>
            <Text style={styles.emptyText}>
              Crie ou reative uma conta para acompanhar seu saldo consolidado.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate('/accounts')}
              style={({ pressed }) => [
                styles.emptyButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.emptyButtonText}>Gerenciar contas</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Transações recentes</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/transactions')}
            style={styles.sectionAction}
          >
            <Text style={styles.sectionLink}>Ver todas</Text>
          </Pressable>
        </View>

        {recentTransactions.length > 0 ? (
          <View style={styles.listCard}>
            {recentTransactions.map((transaction, index) => {
              const palette = getTransactionPalette(transaction.type);
              const description =
                transaction.customDescription?.trim() ||
                transaction.description?.trim() ||
                getDefaultDescription(transaction.type);
              const category = billPaymentIds.has(transaction.id)
                ? BILL_PAYMENT_LABEL
                : getCategoryLabel(transaction, categoriesById);
              const date = formatTransactionDate(transaction.timestamp);
              const meta = [category, date].filter(Boolean).join(' · ');

              return (
                <View
                  key={transaction.id}
                  style={[
                    styles.transactionRow,
                    index < recentTransactions.length - 1 &&
                      styles.rowDivider,
                  ]}
                >
                  <View
                    style={[
                      styles.transactionIcon,
                      { backgroundColor: palette.background },
                    ]}
                  >
                    <SymbolView name={palette.icon} size={19} tintColor={palette.color} />
                  </View>

                  <View style={styles.transactionInfo}>
                    <Text
                      style={styles.transactionDescription}
                      numberOfLines={1}
                    >
                      {description}
                    </Text>
                    <Text style={styles.transactionMeta} numberOfLines={1}>
                      {meta}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.transactionAmount,
                      { color: palette.color },
                    ]}
                    numberOfLines={1}
                  >
                    {hidden ? (
                      '••••••'
                    ) : (
                      <>
                        {palette.prefix}
                        {formatCurrency(
                          transaction.amount,
                          transaction.currency,
                        )}
                      </>
                    )}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nenhuma transação registrada</Text>
            <Text style={styles.emptyText}>
              Suas movimentações mais recentes aparecerão aqui.
            </Text>
          </View>
        )}
        <MobileDashboardUpcomingCommitments />
        <MobileDashboardInvoiceEvolution />
      </ScrollView>

      {newTransactionOpen ? (
        <TransactionFormModal
          mode="create"
          accounts={accounts}
          categories={categories}
          onClose={() => setNewTransactionOpen(false)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: mobileLayout.horizontalPadding,
    paddingTop: mobileLayout.contentPaddingTop,
    paddingBottom: mobileLayout.contentPaddingBottom,
    maxWidth: mobileLayout.contentMaxWidth,
    width: '100%',
    alignSelf: 'center',
  },
  loadingContent: {
    flex: 1,
    paddingHorizontal: mobileLayout.horizontalPadding,
    paddingTop: mobileLayout.contentPaddingTop,
    maxWidth: mobileLayout.contentMaxWidth,
    width: '100%',
    alignSelf: 'center',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 80,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.secondary,
  },
  errorBlock: {
    marginBottom: 18,
  },
  retryButton: {
    alignSelf: 'flex-start',
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  retryButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  balanceCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 24,
    padding: 22,
    shadowColor: '#0F2D22',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balanceLabel: {
    fontFamily: mobileFont,
    fontVariant: ['tabular-nums'],
    fontSize: 13,
    fontWeight: '600',
    color: '#D9E8E0',
  },
  balanceToggleButton: {
    width: mobileTouchTarget,
    height: mobileTouchTarget,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceTogglePressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  balanceValue: {
    fontFamily: mobileFont,
    marginTop: 14,
    fontSize: 34,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  balanceFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.18)',
  },
  balanceStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceFooterText: {
    fontVariant: ['tabular-nums'],
    fontSize: 11,
    fontWeight: '600',
    color: '#D9E8E0',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 26,
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: mobileFont,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  sectionAction: { minHeight: mobileTouchTarget, justifyContent: 'center', paddingHorizontal: 4 },
  sectionLink: {
    fontFamily: mobileFont,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 12,
  },
  monthArrow: {
    width: mobileTouchTarget,
    height: mobileTouchTarget,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowPressed: {
    backgroundColor: COLORS.primarySoft,
  },
  monthLabel: {
    fontFamily: mobileFont,
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  summaryLabel: {
    fontFamily: mobileFont,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  summaryValue: {
    fontFamily: mobileFont,
    marginTop: 6,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  resultCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
  },
  resultInfo: {
    flex: 1,
  },
  resultLabel: {
    fontFamily: mobileFont,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  resultHint: {
    marginTop: 4,
    fontSize: 11,
    color: COLORS.secondary,
  },
  resultValue: {
    fontFamily: mobileFont,
    fontSize: 19,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  accountIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  accountInfo: {
    flex: 1,
    minWidth: 0,
  },
  accountName: {
    fontFamily: mobileFont,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  accountType: {
    marginTop: 3,
    fontSize: 11,
    color: COLORS.secondary,
  },
  accountBalance: {
    fontFamily: mobileFont,
    marginLeft: 10,
    maxWidth: '45%',
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  transactionInfo: {
    flex: 1,
    minWidth: 0,
  },
  transactionDescription: {
    fontFamily: mobileFont,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  transactionMeta: {
    marginTop: 4,
    fontSize: 11,
    color: COLORS.secondary,
  },
  transactionAmount: {
    fontFamily: mobileFont,
    marginLeft: 10,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.secondary,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  emptyButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.4,
  },
});

export default function HomeScreen() {
  const isDesktop = useIsDesktopLayout();

  if (isDesktop) {
    return <DesktopDashboard />;
  }

  return <MobileDashboardScreen />;
}
