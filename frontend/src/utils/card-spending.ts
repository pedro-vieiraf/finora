import type { Category } from '../services/categories-api';
import type { OpenFinanceCard } from '../services/open-finance-card-bills-api';
import type { Transaction } from '../services/transactions-api';

export const BILL_PAYMENT_LABEL = 'Pagamento de fatura';
export const CARD_SPENDING_CATEGORY = { id: 'card-spending', name: 'Compras no cartão' };

const MAX_DAYS_APART = 3;
const DAY_MS = 86_400_000;

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase();
}

export function isBillPaymentCategory(category: Pick<Category, 'name'>) {
  return normalize(category.name) === normalize(BILL_PAYMENT_LABEL);
}

function describesBillPayment(description: string | null) {
  const text = normalize(description ?? '');
  return text.includes('FATURA') || (text.includes('CARTAO') && !text.includes('COMPRA'));
}

function daysApart(first: string, second: string) {
  return Math.abs(Date.parse(first.slice(0, 10)) - Date.parse(second.slice(0, 10))) / DAY_MS;
}

/** Débitos bancários que podem quitar uma fatura: marcados pela pessoa ou, sem categoria, descritos assim. */
export function findBillPaymentDebits(
  transactions: readonly Transaction[],
  categories: readonly Category[],
): Transaction[] {
  const markedCategoryIds = new Set(categories.filter(isBillPaymentCategory).map(({ id }) => id));
  return transactions.filter(({ source, type, categoryId, description }) =>
    source === 'OPEN_FINANCE' && type === 'EXPENSE'
    && (categoryId ? markedCategoryIds.has(categoryId) : describesBillPayment(description)));
}

/**
 * Débitos bancários que quitam faturas. A categoria escolhida pela pessoa
 * prevalece; sem categoria, só um candidato único e inequívoco é reconhecido.
 */
export function findBillPaymentIds(
  transactions: readonly Transaction[],
  cards: readonly OpenFinanceCard[],
  categories: readonly Category[],
): Set<string> {
  const debits = findBillPaymentDebits(transactions, categories);
  const ids = new Set(debits.filter(({ categoryId }) => categoryId).map(({ id }) => id));
  const candidates = debits.filter(({ categoryId }) => !categoryId);

  for (const payment of cards.flatMap((card) => card.bills.flatMap((bill) => bill.payments))) {
    const { date, amount, currency } = payment;
    if (!date || amount === null) continue;
    const matches = candidates.filter((debit) =>
      debit.currency === (currency ?? 'BRL')
      && Math.round(debit.amount * 100) === Math.round(Math.abs(amount) * 100)
      && daysApart(debit.timestamp, date) <= MAX_DAYS_APART);
    if (matches.length === 1) ids.add(matches[0].id);
  }
  return ids;
}

/**
 * Base dos totais de receitas e despesas: a compra no cartão é a despesa e o
 * pagamento da fatura só quita a dívida. Não use para listar o extrato.
 */
export function toSpendingTransactions(
  transactions: readonly Transaction[],
  cards: readonly OpenFinanceCard[],
  billPaymentIds: ReadonlySet<string>,
): Transaction[] {
  return [
    ...transactions.filter(({ id }) => !billPaymentIds.has(id)),
    ...cards.flatMap((card) => (card.expenses ?? []).map((expense): Transaction => ({
      id: `${card.id}:${expense.id}`,
      accountId: card.id,
      destinationAccountId: null,
      categoryId: CARD_SPENDING_CATEGORY.id,
      amount: expense.amount,
      currency: expense.currency ?? 'BRL',
      description: expense.description,
      timestamp: expense.date,
      source: 'OPEN_FINANCE',
      type: 'EXPENSE',
      recurrenceId: null,
      occurrenceDate: null,
    }))),
  ];
}
