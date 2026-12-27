import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TrackSubscriptionButton } from '@/components/recurrences/track-subscription-button';
import { TransactionFormModal, type TransactionFormMode } from '@/components/transactions/transaction-form-modal';
import { AppText } from '@/components/ui/app-text';
import {
  dayHeading,
  EmptyState,
  FloatingAction,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  MonthSwitcher,
  parseDateKey,
  TransactionRow,
  transactionIcon,
} from '@/components/ui/finance';
import { fontFamilies, layout, radius, space, typography, type Palette } from '@/constants/design-tokens';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useCardSpending } from '@/hooks/use-card-spending';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import { useTransactionsShortcut } from '@/hooks/use-transactions-shortcut';
import { getAccounts, type Account } from '@/services/accounts-api';
import { getCategories, type Category } from '@/services/categories-api';
import type { TransactionType } from '@/services/transactions-api';
import type { ListedTransaction } from '@/utils/card-spending';
import { filterTransactionsByMonth, summarizeTransactions } from '@/utils/financial-summary';
import { maskMoney } from '@/utils/privacy';
import { describeTransaction } from '@/utils/transaction-display';
import { sortTransactionsByTimestampDescending } from '@/utils/transaction-sort';

type Filter = 'ALL' | 'CARD' | TransactionType;

const FILTERS: { label: string; value: Filter }[] = [
  { label: 'Todas', value: 'ALL' },
  { label: 'Cartão', value: 'CARD' },
  { label: 'Receitas', value: 'INCOME' },
  { label: 'Despesas', value: 'EXPENSE' },
  { label: 'Transferências', value: 'TRANSFER' },
];

function localDateKey(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR');
}

/** Transações no celular: mês, resumo, busca, filtros e lista por dia. */
export function TransactionsMobileView() {
  const { showToast } = useFeedback();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refreshTransactions,
  } = useOperationalTransactions();

  const {
    refreshCards, cardTransactions, spendingTransactions, billPaymentIds, cardNotice,
  } = useCardSpending(transactions);

  const [monthOffset, setMonthOffset] = useState(0);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: TransactionFormMode; id: string | null } | null>(null);

  useTransactionsShortcut((type, offset) => {
    setFilter(type);
    setMonthOffset(offset);
    setQuery('');
  });

  const load = useCallback(async () => {
    setScreenError(null);
    try {
      const [loadedAccounts, loadedCategories] = await Promise.all([getAccounts(), getCategories(), refreshTransactions()]);
      setAccounts(loadedAccounts);
      setCategories(loadedCategories);
    } catch (cause) {
      setScreenError(cause instanceof Error ? cause.message : 'Não foi possível carregar as transações.');
    } finally {
      setReferencesLoading(false);
    }
  }, [refreshTransactions]);

  useFocusEffect(
    useCallback(() => {
      void load();
      // O backend pode gerar lançamentos recorrentes com a tela aberta.
      const intervalId = setInterval(() => {
        void refreshTransactions({ silent: true }).catch(() => {
          // O erro fica disponível no estado do context.
        });
      }, 10_000);
      return () => clearInterval(intervalId);
    }, [load, refreshTransactions]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), refreshCards()]);
    setRefreshing(false);
  };

  const selectedMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);
  const monthKey = `${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, '0')}`;

  const rows = useMemo(() => {
    const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    return sortTransactionsByTimestampDescending<ListedTransaction>([...transactions, ...cardTransactions])
      .map((transaction) => ({
        transaction,
        date: localDateKey(transaction.timestamp),
        ...describeTransaction(transaction, accountNames, categoryNames, billPaymentIds.has(transaction.id)),
      }))
      .filter((row) => row.date.startsWith(monthKey));
  }, [accounts, billPaymentIds, cardTransactions, categories, monthKey, transactions]);

  const summary = useMemo(
    () =>
      summarizeTransactions(filterTransactionsByMonth(spendingTransactions, selectedMonth)),
    [selectedMonth, spendingTransactions],
  );
  const { result } = summary;
  const transferTotal = rows.reduce(
    (total, { transaction }) =>
      transaction.type === 'TRANSFER' && transaction.currency === 'BRL' ? total + transaction.amount : total,
    0,
  );

  const groups = useMemo(() => {
    const search = normalize(query);
    const visible = rows.filter(
      (row) =>
        (filter === 'ALL' || (filter === 'CARD' ? !!row.transaction.card : row.transaction.type === filter)) &&
        (!search || normalize(`${row.title} ${row.transaction.description ?? ''} ${row.detail} ${row.transaction.card?.name ?? ''}`).includes(search)),
    );
    const grouped: { date: string; rows: typeof visible }[] = [];
    for (const row of visible) {
      const last = grouped[grouped.length - 1];
      if (last?.date === row.date) last.rows.push(row);
      else grouped.push({ date: row.date, rows: [row] });
    }
    return grouped;
  }, [filter, query, rows]);

  const openCreate = () => {
    if (!accounts.some((account) => account.status === 'ACTIVE')) {
      showToast({
        variant: 'warning',
        title: 'Nenhuma conta ativa',
        message: 'Crie ou reative uma conta antes de registrar uma transação.',
      });
      return;
    }
    setForm({ mode: 'create', id: null });
  };

  const loading = referencesLoading || transactionsLoading;
  const error = screenError ?? transactionsError;
  const searching = query.trim().length > 0 || filter !== 'ALL';

  let list;
  if (loading && rows.length === 0) {
    list = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando transações</AppText>
      </View>
    );
  } else if (error) {
    list = (
      <EmptyState
        title="Não foi possível carregar as transações"
        text={error}
        action={
          <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.link}>
            <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
          </Pressable>
        }
      />
    );
  } else if (groups.length === 0) {
    list = (
      <EmptyState
        title={searching ? 'Nada encontrado' : 'Nenhuma movimentação neste mês'}
        text={searching ? 'Tente outro termo ou outro filtro.' : 'Use Lançar para registrar uma entrada ou saída.'}
      />
    );
  } else {
    list = groups.map((group) => (
      <View key={group.date} style={styles.group}>
        <AppText variant="labelStrong" tone="secondary" style={styles.groupHeading}>
          {dayHeading(parseDateKey(group.date))}
        </AppText>
        <ListSurface>
          {group.rows.map((row, index) => {
            const tags = [
              ...(row.transaction.pending ? [{ label: 'pendente', dashed: true }] : []),
              ...(row.transaction.recurrenceId ? [{ label: 'fixo' }] : []),
            ];
            const { card } = row.transaction;
            if (card) {
              const expanded = expandedId === row.transaction.id;
              const refund = row.transaction.amount < 0;
              return (
                <View key={row.transaction.id}>
                  <TransactionRow
                    first={index === 0}
                    title={row.title}
                    detailTag={card.name}
                    detail={card.installment ?? (refund ? 'Estorno' : '')}
                    amount={row.transaction.amount}
                    currency={row.transaction.currency}
                    type={refund ? 'INCOME' : 'EXPENSE'}
                    iconName={ICONS.card}
                    onPress={card.canTrack ? () => setExpandedId(expanded ? null : row.transaction.id) : undefined}
                  />
                  {expanded ? (
                    <View style={styles.track}>
                      <AppText variant="label" tone="secondary">Esta cobrança se repete todo mês?</AppText>
                      <TrackSubscriptionButton
                        charge={{ source: 'CARD', cardId: card.id, chargeId: card.chargeId }}
                        description={row.title}
                      />
                    </View>
                  ) : null}
                </View>
              );
            }
            const billPayment = billPaymentIds.has(row.transaction.id);
            return (
              <TransactionRow
                key={row.transaction.id}
                first={index === 0}
                title={row.title}
                detail={row.detail}
                amount={row.transaction.amount}
                currency={row.transaction.currency}
                // Sai da conta, mas não é despesa: aparece sem a cor de gasto.
                type={billPayment ? 'TRANSFER' : row.transaction.type}
                direction={billPayment ? 'out' : undefined}
                iconName={transactionIcon(row.transaction.type, row.categoryName)}
                tags={tags.length > 0 ? tags : undefined}
                onPress={() => setForm({ mode: 'edit', id: row.transaction.id })}
              />
            );
          })}
        </ListSurface>
      </View>
    ));
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          <AppText variant="title" accessibilityRole="header">Transações</AppText>
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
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
            { label: 'Sobrou', value: show(`${result < 0 ? '− ' : ''}${money(result)}`), tone: result < 0 ? 'expense' : 'default' },
          ]}
        />
        {cardNotice ? <AppText variant="label" tone="secondary" style={styles.transfers}>{cardNotice}</AppText> : null}
        {transferTotal > 0 ? (
          <AppText variant="label" tone="secondary" style={styles.transfers}>
            {show(money(transferTotal))} em transferências entre contas, fora do resultado.
          </AppText>
        ) : null}

        <View style={styles.search}>
          <SymbolView name={ICONS.search} size={18} tintColor={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar descrição, categoria ou conta"
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
            returnKeyType="search"
            accessibilityLabel="Buscar transações"
          />
          {query.length > 0 ? (
            <IconButton name={ICONS.close} label="Limpar busca" onPress={() => setQuery('')} />
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll} contentContainerStyle={styles.filters}>
          {FILTERS.map((option) => {
            const selected = filter === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(option.value)}
                style={[styles.filter, selected && styles.filterSelected]}
              >
                <AppText variant="labelStrong" tone={selected ? 'onPrimary' : 'secondary'}>{option.label}</AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {list}
      </ScrollView>

      <FloatingAction label="Lançar" onPress={openCreate} />

      {form ? (
        <TransactionFormModal
          mode={form.mode}
          transactionId={form.id}
          accounts={accounts}
          categories={categories}
          onClose={() => setForm(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: 120 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginRight: -space.sm },
    month: { marginTop: space.sm, marginLeft: -space.sm },
    figures: { marginTop: space.md },
    transfers: { marginTop: space.sm },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      marginTop: space.xxl,
      minHeight: layout.touchTarget,
      paddingLeft: space.md,
      paddingRight: space.xs,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    searchInput: {
      flex: 1,
      minHeight: layout.touchTarget,
      color: colors.text,
      fontFamily: fontFamilies.regular,
      fontSize: typography.body.fontSize,
    },
    filtersScroll: { marginTop: space.md, marginBottom: space.xxl, marginHorizontal: -layout.mobilePadding },
    filters: { gap: space.sm, paddingHorizontal: layout.mobilePadding },
    filter: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: space.md + 2,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    filterSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    group: { marginBottom: space.xl },
    groupHeading: { marginBottom: space.sm },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    track: { gap: space.sm, paddingLeft: 64, paddingRight: space.lg, paddingBottom: space.md },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
  });
}
