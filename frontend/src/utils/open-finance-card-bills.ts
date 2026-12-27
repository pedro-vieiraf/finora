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

/** `unconfirmed`: venceu e nem o banco nem o extrato mostram o pagamento. */
export type ConnectedBillStatus = 'open' | 'closed' | 'paid' | 'unconfirmed';

export type ConnectedBill = {
  card: OpenFinanceCard;
  bill: OpenFinanceBill;
  status: ConnectedBillStatus;
  /** Pagamentos feitos depois do fechamento desta fatura e antes do da seguinte. */
  payments: OpenFinanceBill['payments'];
  remaining: number;
};

export type UnpaidClosedBill = Pick<ConnectedBill, 'card' | 'bill' | 'remaining'>;

export const CONNECTED_BILL_STATUS_LABELS: Record<ConnectedBillStatus, string> = {
  open: 'aberta',
  closed: 'fechada',
  paid: 'paga',
  unconfirmed: 'pagamento não confirmado',
};

export function connectedBillHref(cardId: string, billId: string) {
  return { pathname: '/credit-cards/connected/[cardId]/[billId]', params: { cardId, billId } } as const;
}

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
 * Situação de cada fatura emitida.
 *
 * O banco pode listar numa fatura os pagamentos que quitaram a anterior. Por
 * isso contam os feitos entre o fechamento desta e o da seguinte, em qualquer
 * fatura do cartão. Se o banco não informou, vale um débito do mesmo valor no extrato.
 */
export function describeConnectedBills(
  cards: readonly OpenFinanceCard[],
  paymentDebits: readonly Transaction[],
  today: Date = new Date(),
): ConnectedBill[] {
  const todayKey = dateKey(today);

  return cards.flatMap((card) => card.bills.map((bill): ConnectedBill => {
    const closing = closingKey(bill);
    const nextClosing = card.bills.map(closingKey).filter((key) => key > closing).sort()[0];
    const inWindow = (date: string | null | undefined) =>
      !!date && date >= closing && (!nextClosing || date < nextClosing);

    const currency = bill.currency ?? card.currency ?? 'BRL';
    const payments = [...new Map(card.bills.flatMap((item) => item.payments).map((item) => [item.id, item])).values()]
      .filter((item) => inWindow(item.date) && (item.currency ?? currency) === currency);
    const paid = payments.reduce((total, item) => total + cents(item.amount ?? 0), 0);
    const paidFromStatement = bill.total !== null && paymentDebits.some((debit) =>
      debit.currency === currency && inWindow(debit.timestamp.slice(0, 10))
      && cents(debit.amount) === cents(bill.total ?? 0));
    const remaining = paidFromStatement ? 0 : Math.max(Math.round((bill.total ?? 0) * 100) - paid, 0) / 100;

    let status: ConnectedBillStatus = 'unconfirmed';
    if (closing > todayKey) status = 'open';
    else if (bill.total !== null && remaining === 0) status = 'paid';
    else if (bill.total !== null && bill.dueDate >= todayKey) status = 'closed';

    return { card, bill, status, payments, remaining };
  }));
}
