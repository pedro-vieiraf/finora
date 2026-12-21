import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useAccounts } from '@/contexts/accounts-context';
import { useCreditCards } from '@/contexts/credit-cards-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useDashboardCreditCards } from '@/hooks/use-dashboard-credit-cards';
import { useOpenFinanceCardBills } from '@/hooks/use-open-finance-card-bills';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import { getCategories, type Category } from '@/services/categories-api';
import {
  getTrackedSubscriptions,
  type TrackedSubscription,
} from '@/services/tracked-subscriptions-api';
import type { Transaction } from '@/services/transactions-api';
import { buildAgenda, projectAgendaBalance } from '@/utils/dashboard-agenda';
import { formatDescriptionForDisplay } from '@/utils/display-text';
import {
  filterTransactionsByMonth,
  getActiveAccounts,
  summarizeTransactions,
  sumAccountBalances,
} from '@/utils/financial-summary';
import { sortTransactionsByTimestampDescending } from '@/utils/transaction-sort';

export type DashboardTransaction = {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  amount: number;
  currency: string;
  type: Transaction['type'];
  pending: boolean;
  categoryName: string | null;
};

export type DashboardBill = {
  id: string;
  name: string;
  dueDate: string | null;
  amount: number;
  currency: string;
  note: string;
  cardId: string | null;
  invoiceId: string | null;
};

function transactionTitle(transaction: Transaction) {
  const text = transaction.customDescription?.trim() || transaction.description?.trim();
  if (text) return formatDescriptionForDisplay(text);
  if (transaction.type === 'INCOME') return 'Receita';
  if (transaction.type === 'TRANSFER') return 'Transferência';
  return 'Despesa';
}

/**
 * Dados do Dashboard, compartilhados pelo layout mobile e pelo desktop.
 * Só seleciona e soma valores já informados pela API.
 */
export function useDashboard(recentLimit: number) {
  const { accounts, loading: accountsLoading, error: accountsError, refreshAccounts } = useAccounts();
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refreshTransactions,
  } = useOperationalTransactions();
  const { refreshCreditCards } = useCreditCards();
  const { recurrences, refreshRecurrences } = useRecurrences();
  const { cards: connectedCards } = useOpenFinanceCardBills();
  const creditCards = useDashboardCreditCards(connectedCards);

  const [categories, setCategories] = useState<Category[]>([]);
  const [subscriptions, setSubscriptions] = useState<TrackedSubscription[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const refreshInFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setRefreshing(true);
    await Promise.allSettled([
      refreshAccounts(),
      refreshTransactions(),
      refreshCreditCards({ silent: true }),
      refreshRecurrences(),
      getCategories().then(
        (data) => {
          setCategories(data);
          setCategoriesError(null);
        },
        (error: unknown) => {
          setCategoriesError(error instanceof Error ? error.message : 'Não foi possível carregar as categorias.');
        },
      ),
      // Sem as assinaturas do Open Finance a agenda continua com os demais itens.
      getTrackedSubscriptions().then(setSubscriptions, () => undefined),
    ]);
    refreshInFlight.current = false;
    setRefreshing(false);
    setHasLoadedOnce(true);
  }, [refreshAccounts, refreshCreditCards, refreshRecurrences, refreshTransactions]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const selectedMonth = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const activeAccounts = useMemo(() => getActiveAccounts(accounts), [accounts]);
  const totalBalance = useMemo(() => sumAccountBalances(activeAccounts), [activeAccounts]);
  const checkingAccounts = useMemo(
    () => activeAccounts.filter((account) => account.type === 'CHECKING'),
    [activeAccounts],
  );

  const summary = useMemo(
    () => summarizeTransactions(filterTransactionsByMonth(transactions, selectedMonth)),
    [selectedMonth, transactions],
  );

  const recentTransactions = useMemo<DashboardTransaction[]>(() => {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const accountNames = new Map(accounts.map((account) => [account.id, account.name]));

    return sortTransactionsByTimestampDescending(transactions)
      .slice(0, recentLimit)
      .map((transaction) => {
        const categoryName =
          transaction.type === 'TRANSFER'
            ? 'Transferência'
            : (transaction.categoryId && categoryNames.get(transaction.categoryId)) || null;
        const accountName = accountNames.get(transaction.accountId) ?? null;
        const destinationName = transaction.destinationAccountId
          ? accountNames.get(transaction.destinationAccountId)
          : null;
        const detail =
          transaction.type === 'TRANSFER' && accountName && destinationName
            ? `${accountName} para ${destinationName}`
            : [categoryName ?? 'Sem categoria', accountName].filter(Boolean).join(' · ');

        return {
          id: transaction.id,
          title: transactionTitle(transaction),
          detail,
          timestamp: transaction.timestamp,
          amount: transaction.amount,
          currency: transaction.currency,
          type: transaction.type,
          pending: transaction.pending === true,
          categoryName,
        };
      });
  }, [accounts, categories, recentLimit, transactions]);

  const bills = useMemo<DashboardBill[]>(() => {
    // Uma linha por cartão: a próxima fatura com saldo restante.
    const seenCards = new Set<string>();
    const nextPerCard = creditCards.entries.filter(({ card }) => {
      if (seenCards.has(card.id)) return false;
      seenCards.add(card.id);
      return true;
    });
    const manual = nextPerCard.map(({ card, invoice }) => ({
      id: `invoice:${invoice.id}`,
      name: card.name,
      dueDate: invoice.dueDate,
      amount: invoice.remainingAmount,
      currency: invoice.currency,
      note: card.issuer,
      cardId: card.id,
      invoiceId: invoice.id,
    }));
    const connected = connectedCards.flatMap((card) => {
      const month = card.nextCycle ?? card.nextDueDate?.slice(0, 7);
      const forecast = card.forecasts?.find((item) => item.month === month);
      const amount = forecast?.total ?? card.openBalance;
      if (amount == null) return [];
      return [{
        id: `connected:${card.id}`,
        name: card.bankName,
        dueDate: card.nextDueDate,
        amount,
        currency: forecast?.currency ?? card.currency ?? 'BRL',
        note: forecast?.estimated ? 'Estimativa' : 'Open Finance',
        cardId: null,
        invoiceId: null,
      }];
    });
    return [...manual, ...connected]
      .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  }, [connectedCards, creditCards.entries]);

  const agenda = useMemo(() => {
    const items = buildAgenda({
      recurrences,
      subscriptions,
      invoices: creditCards.entries,
      connectedCards,
    });
    return projectAgendaBalance(
      items.map((item) => ({ ...item, title: formatDescriptionForDisplay(item.title) })),
      sumAccountBalances(checkingAccounts),
      new Set(checkingAccounts.map((account) => account.id)),
    );
  }, [checkingAccounts, connectedCards, creditCards.entries, recurrences, subscriptions]);

  const initialLoading = !hasLoadedOnce && (accountsLoading || transactionsLoading);

  return {
    selectedMonth,
    canGoForward: monthOffset < 0,
    changeMonth: (offset: number) => setMonthOffset((current) => Math.min(current + offset, 0)),
    totalBalance,
    activeAccountCount: activeAccounts.length,
    summary,
    recentTransactions,
    bills,
    agenda,
    evolution: creditCards.evolution,
    invoiceEntries: creditCards.entries,
    connectedCards,
    hasEvolutionData: creditCards.hasEvolutionData,
    accounts,
    categories,
    initialLoading,
    refreshing,
    error: accountsError ?? transactionsError ?? categoriesError,
    refresh,
  };
}
