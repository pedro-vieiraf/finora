import type { Category } from '../services/categories-api';
import type { OpenFinanceBillEntry, OpenFinanceCard } from '../services/open-finance-card-bills-api';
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

/** Se o texto do banco parece o pagamento de uma fatura. */
export function describesBillPayment(description: string | null) {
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

export type CardDetails = {
  id: string;
  name: string;
  chargeId: string;
  installment: string | null;
  /** Se a cobrança pode ser adicionada aos fixos. */
  canTrack: boolean;
};

/** Movimentação exibida em Transações: da conta ou, com `card`, de um cartão conectado. */
export type ListedTransaction = Transaction & { card?: CardDetails };

/** Meia-noite UTC é só uma data. Ao meio-dia, ela cai no mesmo dia no Brasil. */
function keepBankDay(date: string) {
  return date.replace(/T00:00(:00(\.0+)?)?Z$/, 'T12:00:00Z');
}

/** Lançamentos da fatura por dia, do mais recente ao mais antigo; sem data ficam no fim. */
export function groupEntriesByDay(entries: readonly OpenFinanceBillEntry[]) {
  const days = new Map<string, OpenFinanceBillEntry[]>();
  for (const entry of entries) {
    const date = entry.date ? new Date(keepBankDay(entry.date)) : null;
    const key = date
      ? [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
      : '';
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([date, items]) => ({ date, entries: items }));
}

/** Compras (positivas) e estornos (negativos), cada parcela no próprio mês. */
export function toCardTransactions(cards: readonly OpenFinanceCard[]): ListedTransaction[] {
  return cards.flatMap((card) => {
    const purchases = new Map((card.purchases ?? []).map((entry) => [entry.id, entry]));
    return (card.expenses ?? []).map((expense): ListedTransaction => {
      const { installmentNumber, totalInstallments, subscriptionEligible } = purchases.get(expense.id) ?? {};
      return {
        id: `${card.id}:${expense.id}`,
        accountId: card.id,
        destinationAccountId: null,
        categoryId: CARD_SPENDING_CATEGORY.id,
        amount: expense.amount,
        currency: expense.currency ?? 'BRL',
        description: expense.description ?? (expense.amount < 0 ? 'Estorno' : 'Compra no cartão'),
        timestamp: keepBankDay(expense.date),
        source: 'OPEN_FINANCE',
        type: 'EXPENSE',
        recurrenceId: null,
        occurrenceDate: null,
        card: {
          id: card.id,
          name: card.bankName,
          chargeId: expense.id,
          installment: installmentNumber && totalInstallments && totalInstallments > 1
            ? `parcela ${installmentNumber}/${totalInstallments}` : null,
          canTrack: subscriptionEligible === true,
        },
      };
    });
  });
}

/**
 * Base dos totais de receitas e despesas: a compra no cartão é a despesa e o
 * pagamento da fatura só quita a dívida. Não use para listar o extrato.
 */
export function toSpendingTransactions(
  transactions: readonly Transaction[],
  cards: readonly OpenFinanceCard[],
  billPaymentIds: ReadonlySet<string>,
): ListedTransaction[] {
  return [...transactions.filter(({ id }) => !billPaymentIds.has(id)), ...toCardTransactions(cards)];
}
