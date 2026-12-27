import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useAccounts } from '@/contexts/accounts-context';
import { useCreditCards } from '@/contexts/credit-cards-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useCardSpending } from '@/hooks/use-card-spending';
import { useDashboardCreditCards } from '@/hooks/use-dashboard-credit-cards';
import { useOperationalTransactions } from '@/hooks/use-operational-transactions';
import { getCategories, type Category } from '@/services/categories-api';
import {
  getTrackedSubscriptions,
  type TrackedSubscription,
} from '@/services/tracked-subscriptions-api';
import type { Transaction } from '@/services/transactions-api';
import { buildAgenda, projectAgendaBalance } from '@/utils/dashboard-agenda';
import { formatDescriptionForDisplay } from '@/utils/display-text';
import { describeTransaction } from '@/utils/transaction-display';
import {
  filterTransactionsByMonth,
  getActiveAccounts,
  summarizeTransactions,
  sumAccountBalances,
} from '@/utils/financial-summary';
import type { ListedTransaction } from '@/utils/card-spending';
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
  cardName: string | null;
  billPayment: boolean;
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
  /** Fatura emitida de cartão conectado, com página própria. */
  connected?: { cardId: string; billId: string };
};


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
  const {
    cards: connectedCards, refreshCards, cardTransactions, spendingTransactions, billPaymentIds, closedBills, cardNotice,
  } = useCardSpending(transactions);
  const { refreshCreditCards } = useCreditCards();
  const { recurrences, refreshRecurrences } = useRecurrences();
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
    () => summarizeTransactions(filterTransactionsByMonth(spendingTransactions, selectedMonth)),
    [selectedMonth, spendingTransactions],
  );

  const recentTransactions = useMemo<DashboardTransaction[]>(() => {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const accountNames = new Map(accounts.map((account) => [account.id, account.name]));

    return sortTransactionsByTimestampDescending<ListedTransaction>([...transactions, ...cardTransactions])
      .slice(0, recentLimit)
      .map((transaction) => {
        const { title, detail, categoryName } = describeTransaction(
          transaction, accountNames, categoryNames, billPaymentIds.has(transaction.id),
        );

        return {
          id: transaction.id,
          title,
          detail: transaction.card
            ? transaction.card.installment ?? (transaction.amount < 0 ? 'Estorno' : '')
            : detail,
          timestamp: transaction.timestamp,
          amount: transaction.amount,
          currency: transaction.currency,
          type: transaction.type,
          pending: transaction.pending === true,
          categoryName,
          cardName: transaction.card?.name ?? null,
          billPayment: billPaymentIds.has(transaction.id),
        };
      });
  }, [accounts, billPaymentIds, cardTransactions, categories, recentLimit, transactions]);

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
    const closed = closedBills.map(({ card, bill, remaining }) => ({
      id: `closed-bill:${bill.id}`,
      name: card.bankName,
      dueDate: bill.dueDate,
      amount: remaining,
      currency: bill.currency ?? card.currency ?? 'BRL',
      note: 'Fechada',
      cardId: null,
      invoiceId: null,
      connected: { cardId: card.id, billId: bill.id },
    }));
    const connected = connectedCards.flatMap((card) => {
      if (closedBills.some((item) => item.card.id === card.id)) return [];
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
    return [...manual, ...closed, ...connected]
      .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  }, [closedBills, connectedCards, creditCards.entries]);

  const agenda = useMemo(() => {
    const items = buildAgenda({
      recurrences,
      subscriptions,
      invoices: creditCards.entries,
      connectedCards,
      closedBills,
    });
    return projectAgendaBalance(
      items.map((item) => ({ ...item, title: formatDescriptionForDisplay(item.title) })),
      sumAccountBalances(checkingAccounts),
      new Set(checkingAccounts.map((account) => account.id)),
    );
  }, [checkingAccounts, closedBills, connectedCards, creditCards.entries, recurrences, subscriptions]);

  const initialLoading = !hasLoadedOnce && (accountsLoading || transactionsLoading);

  return {
    selectedMonth,
    canGoForward: monthOffset < 0,
    changeMonth: (offset: number) => setMonthOffset((current) => Math.min(current + offset, 0)),
    totalBalance,
    activeAccountCount: activeAccounts.length,
    summary,
    cardNotice,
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
    // Os cartões já recarregam ao focar a tela; aqui é o pedido explícito.
    refresh: async () => { await Promise.all([refresh(), refreshCards()]); },
  };
}
