import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import {
  dayHeading,
  EmptyState,
  formatAmount,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  MonthSwitcher,
  parseDateKey,
  PrimaryButton,
  Tag,
  TransactionRow,
  transactionIcon,
} from '@/components/ui/finance';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { useAccounts } from '@/contexts/accounts-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import { getCategories, type Category } from '@/services/categories-api';
import type { Transaction, TransactionType } from '@/services/transactions-api';
import { formatAccountType } from '@/utils/accounts';
import { summarizeTransactions } from '@/utils/financial-summary';
import { maskMoney } from '@/utils/privacy';
import { transactionTitle } from '@/utils/transaction-display';
import { compareTransactionsByTimestampDescending } from '@/utils/transaction-sort';

type Filter = 'ALL' | TransactionType;

const FILTERS: { label: string; value: Filter }[] = [
  { label: 'Todas', value: 'ALL' },
  { label: 'Receitas', value: 'INCOME' },
  { label: 'Despesas', value: 'EXPENSE' },
  { label: 'Transferências', value: 'TRANSFER' },
];

function localDateKey(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/** Detalhe da linha visto a partir desta conta: categoria ou o outro lado da transferência. */
function rowDetail(
  transaction: Transaction,
  accountId: string,
  accountNames: Map<string, string>,
  categoryNames: Map<string, string>,
) {
  if (transaction.type !== 'TRANSFER') {
    return (transaction.categoryId && categoryNames.get(transaction.categoryId)) || 'Sem categoria';
  }
  if (transaction.accountId === accountId) {
    const destination = transaction.destinationAccountId && accountNames.get(transaction.destinationAccountId);
    return `Enviada para ${destination || 'Conta excluída'}`;
  }
  return `Recebida de ${accountNames.get(transaction.accountId) ?? 'Conta excluída'}`;
}

/** Conta no celular: saldo atual, resumo do mês e movimentações por dia. */
export function AccountDetailsMobileView() {
  const router = useRouter();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, loading: accountsLoading, error: accountsError, refreshAccounts } = useAccounts();
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refreshTransactions,
  } = useOperationalTransactions();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlight = useRef(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [filter, setFilter] = useState<Filter>('ALL');

  const account = useMemo(() => accounts.find((item) => item.id === id), [accounts, id]);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      setCategories(await getCategories());
    } catch (cause) {
      setCategoriesError(cause instanceof Error ? cause.message : 'Não foi possível carregar as categorias.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const refreshDetails = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setRefreshing(true);
    await Promise.allSettled([refreshAccounts(), refreshTransactions(), loadCategories()]);
    refreshInFlight.current = false;
    setRefreshing(false);
    setHasLoadedOnce(true);
  }, [loadCategories, refreshAccounts, refreshTransactions]);

  useFocusEffect(
    useCallback(() => {
      void refreshDetails();
    }, [refreshDetails]),
  );

  const selectedMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);
  const monthKey = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;

  const accountTransactions = useMemo(
    () =>
      transactions
        .filter((transaction) => transaction.accountId === id || transaction.destinationAccountId === id)
        .sort(compareTransactionsByTimestampDescending)
        .map((transaction) => ({ transaction, date: localDateKey(transaction.timestamp) })),
    [id, transactions],
  );

  const monthRows = useMemo(
    () => accountTransactions.filter((row) => row.date.startsWith(monthKey)),
    [accountTransactions, monthKey],
  );

  // Só receitas e despesas desta conta; transferências ficam de fora.
  const summary = useMemo(
    () =>
      summarizeTransactions(
        monthRows.map((row) => row.transaction).filter((transaction) => transaction.accountId === id),
      ),
    [id, monthRows],
  );

  const groups = useMemo(() => {
    const grouped: { date: string; rows: typeof monthRows }[] = [];
    for (const row of monthRows) {
      if (filter !== 'ALL' && row.transaction.type !== filter) continue;
      const last = grouped[grouped.length - 1];
      if (last?.date === row.date) last.rows.push(row);
      else grouped.push({ date: row.date, rows: [row] });
    }
    return grouped;
  }, [filter, monthRows]);

  const accountNames = useMemo(() => new Map(accounts.map((item) => [item.id, item.name])), [accounts]);
  const categoryNames = useMemo(() => new Map(categories.map((item) => [item.id, item.name])), [categories]);

  const back = (
    <IconButton name={ICONS.previous} label="Voltar para contas" onPress={() => router.back()} />
  );

  if (!account) {
    const loadingAccount = accountsLoading || !hasLoadedOnce;
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.content}>
          <View style={styles.top}>{back}</View>
          {loadingAccount ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando conta</AppText>
            </View>
          ) : (
            <EmptyState
              title={accountsError ? 'Não foi possível carregar a conta' : 'Conta não encontrada'}
              text={accountsError ?? 'Ela pode ter sido excluída ou não estar mais disponível.'}
              action={
                <View style={styles.emptyActions}>
                  {accountsError ? (
                    <PrimaryButton label="Tentar de novo" iconName={ICONS.refresh} onPress={() => void refreshDetails()} />
                  ) : (
                    <PrimaryButton label="Voltar para contas" iconName={ICONS.previous} onPress={() => router.back()} />
                  )}
                </View>
              }
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const error = accountsError ?? transactionsError ?? categoriesError;
  const historyLoading = (transactionsLoading || categoriesLoading) && accountTransactions.length === 0;
  const statusTag =
    account.status === 'DELETED' ? 'excluída' : account.status === 'INACTIVE' ? 'inativa' : null;

  let list;
  if (historyLoading) {
    list = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando movimentações</AppText>
      </View>
    );
  } else if (groups.length === 0) {
    list = (
      <EmptyState
        title={monthRows.length > 0 ? 'Nada neste filtro' : 'Nenhuma movimentação neste mês'}
        text={monthRows.length > 0 ? 'Tente outro filtro.' : 'Escolha outro mês ou registre uma transação em Transações.'}
      />
    );
  } else {
    list = groups.map((group) => (
      <View key={group.date} style={styles.group}>
        <AppText variant="labelStrong" tone="secondary" style={styles.groupHeading}>
          {dayHeading(parseDateKey(group.date))}
        </AppText>
        <ListSurface>
          {group.rows.map(({ transaction }, index) => {
            const categoryName = transaction.categoryId ? categoryNames.get(transaction.categoryId) ?? null : null;
            return (
              <TransactionRow
                key={transaction.id}
                first={index === 0}
                title={transactionTitle(transaction)}
                detail={rowDetail(transaction, id, accountNames, categoryNames)}
                amount={transaction.amount}
                currency={transaction.currency}
                type={transaction.type}
                // Na conta de origem a transferência sai; na de destino, entra.
                direction={transaction.accountId === id ? 'out' : 'in'}
                iconName={transactionIcon(transaction.type, categoryName)}
                tags={transaction.pending ? [{ label: 'pendente', dashed: true }] : undefined}
              />
            );
          })}
        </ListSurface>
      </View>
    ));
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshDetails()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          {back}
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        </View>

        <View style={styles.heading}>
          <View style={styles.inline}>
            <AppText variant="title" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>
              {account.name}
            </AppText>
            {statusTag ? <Tag label={statusTag} dashed /> : null}
          </View>
          <AppText tone="secondary">
            {formatAccountType(account.type)}
            {account.source === 'OPEN_FINANCE' ? ', Open Finance' : ''}
          </AppText>
        </View>

        {error ? (
          <View style={styles.error}>
            <InlineFeedback variant="error" title="Não foi possível atualizar" message={error} />
            <Pressable accessibilityRole="button" onPress={() => void refreshDetails()} disabled={refreshing} style={styles.link}>
              <AppText variant="labelStrong" tone="primary">{refreshing ? 'Atualizando' : 'Tentar de novo'}</AppText>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.hero}>
          <AppText tone="secondary">Saldo atual</AppText>
          <View style={styles.balanceRow}>
            {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText
              variant="display"
              tone={account.balance < 0 ? 'expense' : 'default'}
              numeric
              accessibilityLabel={`Saldo atual ${money(account.balance)}`}
            >
              {hidden ? show('') : `${account.balance < 0 ? '− ' : ''}${formatAmount(Math.abs(account.balance))}`}
            </AppText>
          </View>
        </View>

        <View style={styles.month}>
          <MonthSwitcher
            month={selectedMonth}
            onChange={(offset) => setMonthOffset((current) => Math.min(current + offset, 0))}
            canGoForward={monthOffset < 0}
          />
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            { label: 'Entrou', value: show(money(summary.income)), tone: 'income' },
            { label: 'Saiu', value: show(money(summary.expense)), tone: 'expense' },
          ]}
        />
        <AppText variant="label" tone="secondary" style={styles.note}>
          Transferências entre contas ficam fora destes totais. O pagamento de fatura entra em “Saiu”, porque sai desta conta.
        </AppText>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll} contentContainerStyle={styles.filters}>
          {FILTERS.map((option) => {
            const selected = filter === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(option.value)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <AppText variant="labelStrong" tone={selected ? 'onPrimary' : 'secondary'}>{option.label}</AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {list}
      </ScrollView>
    </SafeAreaView>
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
    error: { marginTop: space.lg },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
    hero: { marginTop: space.xxl, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    month: { marginTop: space.xxl, marginLeft: -space.sm },
    figures: { marginTop: space.sm },
    note: { marginTop: space.sm },
    filtersScroll: { marginTop: space.xxl, marginBottom: space.xxl, marginHorizontal: -layout.mobilePadding },
    filters: { gap: space.sm, paddingHorizontal: layout.mobilePadding },
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: space.md + 2,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    group: { marginBottom: space.xl },
    groupHeading: { marginBottom: space.sm },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    emptyActions: { marginTop: space.md, alignSelf: 'flex-start' },
  });
}
