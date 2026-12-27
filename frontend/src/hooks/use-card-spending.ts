import { useEffect, useMemo, useState } from 'react';

import { useOpenFinanceCardBills } from '@/hooks/use-open-finance-card-bills';
import { getCategories, type Category } from '@/services/categories-api';
import type { Transaction } from '@/services/transactions-api';
import { findBillPaymentDebits, findBillPaymentIds, toCardTransactions, toSpendingTransactions } from '@/utils/card-spending';
import { describeConnectedBills } from '@/utils/open-finance-card-bills';

export function useCardSpending(transactions: Transaction[]) {
  const { cards, loading, error, refresh: refreshCards } = useOpenFinanceCardBills();
  const [categories, setCategories] = useState<Category[]>([]);

  // Marcar um pagamento pode criar a categoria enquanto a tela está aberta.
  const hasUnknownCategory = transactions.some(({ categoryId }) =>
    categoryId && !categories.some(({ id }) => id === categoryId));

  useEffect(() => {
    if (!hasUnknownCategory) return;
    let active = true;
    getCategories().then(
      (result) => { if (active) setCategories(result); },
      () => undefined,
    );
    return () => { active = false; };
  }, [hasUnknownCategory]);

  const billPaymentIds = useMemo(
    () => findBillPaymentIds(transactions, cards, categories),
    [transactions, cards, categories],
  );
  const cardTransactions = useMemo(() => toCardTransactions(cards), [cards]);
  const spendingTransactions = useMemo(
    () => toSpendingTransactions(transactions, cards, billPaymentIds),
    [transactions, cards, billPaymentIds],
  );

  const bills = useMemo(
    () => describeConnectedBills(cards, findBillPaymentDebits(transactions, categories)),
    [transactions, cards, categories],
  );

  const closedBills = useMemo(() => bills.filter(({ status }) => status === 'closed'), [bills]);

  let cardNotice: string | null = null;
  if (loading) cardNotice = 'Carregando compras no cartão...';
  else if (error) cardNotice = 'Compras no cartão indisponíveis. O total pode estar incompleto.';

  return {
    cards, refreshCards, cardTransactions, spendingTransactions, billPaymentIds, cardNotice,
    bills, closedBills, cardsLoading: loading, cardsError: error,
  };
}
