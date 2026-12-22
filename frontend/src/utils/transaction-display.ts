import type { Transaction } from '@/services/transactions-api';
import { BILL_PAYMENT_LABEL } from '@/utils/card-spending';
import { formatDescriptionForDisplay } from '@/utils/display-text';

/** Título, categoria e detalhe de uma transação, prontos para exibir em listas. */
export type TransactionDisplay = {
  title: string;
  categoryName: string | null;
  accountName: string | null;
  detail: string;
};

export function transactionTitle(transaction: Transaction) {
  const text = transaction.customDescription?.trim() || transaction.description?.trim();
  if (text) return formatDescriptionForDisplay(text);
  if (transaction.type === 'INCOME') return 'Receita';
  if (transaction.type === 'TRANSFER') return 'Transferência';
  return 'Despesa';
}

export function describeTransaction(
  transaction: Transaction,
  accountNames: Map<string, string>,
  categoryNames: Map<string, string>,
  isBillPayment = false,
): TransactionDisplay {
  const categoryName =
    transaction.type === 'TRANSFER'
      ? 'Transferência'
      : isBillPayment
        ? BILL_PAYMENT_LABEL
        : (transaction.categoryId && categoryNames.get(transaction.categoryId)) || null;
  const accountName = accountNames.get(transaction.accountId) ?? null;
  const destinationName = transaction.destinationAccountId
    ? accountNames.get(transaction.destinationAccountId) ?? null
    : null;
  const detail =
    transaction.type === 'TRANSFER' && accountName && destinationName
      ? `${accountName} para ${destinationName}`
      : [categoryName ?? 'Sem categoria', accountName ?? 'Conta excluída'].join(' · ');

  return { title: transactionTitle(transaction), categoryName, accountName, detail };
}
