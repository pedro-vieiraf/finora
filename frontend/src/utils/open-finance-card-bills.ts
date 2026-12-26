import type { OpenFinanceBill, OpenFinanceCard } from '../services/open-finance-card-bills-api';
import type { Transaction } from '../services/transactions-api';

export function describeNextConnectedBill(card: OpenFinanceCard) {
  const month = card.nextCycle ?? card.nextDueDate?.slice(0, 7) ?? null;
  return {
    month,
    dueDate: card.nextDueDate ?? null,
    forecast: card.forecasts?.find((item) => item.month === month) ?? null,
  };
}

export type UnpaidClosedBill = { card: OpenFinanceCard; bill: OpenFinanceBill; remaining: number };

/** Dias entre fechamento e vencimento quando o banco não informa o fechamento. */
const DEFAULT_CLOSING_GAP_DAYS = 10;

function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function closingKey(bill: OpenFinanceBill) {
  if (bill.closingDate) return bill.closingDate;
  const [year, month, day] = bill.dueDate.split('-').map(Number);
  return dateKey(new Date(year, month - 1, day - DEFAULT_CLOSING_GAP_DAYS));
}

const cents = (value: number) => Math.round(Math.abs(value) * 100);

/**
 * Faturas já fechadas, até o vencimento, com o que falta pagar.
 *
 * O banco pode listar numa fatura os pagamentos que quitaram a anterior. Por
 * isso só contam os feitos a partir do fechamento, em qualquer fatura do
 * cartão. Se o banco ainda não informou, vale um débito do mesmo valor no extrato.
 */
export function findUnpaidClosedBills(
  cards: readonly OpenFinanceCard[],
  paymentDebits: readonly Transaction[],
  today: Date = new Date(),
): UnpaidClosedBill[] {
  const todayKey = dateKey(today);

  return cards.flatMap((card) => card.bills.flatMap((bill) => {
    const closing = closingKey(bill);
    if (bill.total === null || bill.dueDate < todayKey || closing > todayKey) return [];

    const currency = bill.currency ?? card.currency ?? 'BRL';
    const payments = new Map(card.bills.flatMap((item) => item.payments).map((item) => [item.id, item]));
    const paid = [...payments.values()]
      .filter((item) => item.date && item.date >= closing && (item.currency ?? currency) === currency)
      .reduce((total, item) => total + cents(item.amount ?? 0), 0);
    const paidFromStatement = paymentDebits.some((debit) =>
      debit.currency === currency && debit.timestamp.slice(0, 10) >= closing
      && cents(debit.amount) === cents(bill.total ?? 0));
    const remaining = Math.round(bill.total * 100) - paid;

    return remaining > 0 && !paidFromStatement ? [{ card, bill, remaining: remaining / 100 }] : [];
  }));
}
