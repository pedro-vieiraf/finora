import type { CreditCard } from '../services/credit-cards-api';
import type { CreditCardInvoice } from '../services/credit-card-invoices-api';
import type { OpenFinanceCard } from '../services/open-finance-card-bills-api';
import type { Recurrence } from '../services/recurrences-api';
import type { TrackedSubscription } from '../services/tracked-subscriptions-api';
import type { UnpaidClosedBill } from './open-finance-card-bills';

export type AgendaKind = 'income' | 'expense' | 'bill';

export type AgendaItem = {
  id: string;
  /** Data local `AAAA-MM-DD`. */
  date: string;
  title: string;
  detail: string;
  amount: number;
  currency: string;
  kind: AgendaKind;
  /** Valor estimado (previsão do Open Finance). */
  estimated: boolean;
  /** Conta de origem, quando conhecida (recorrências manuais). */
  accountId: string | null;
  /**
   * Se o item mexe no caixa. Assinaturas cobradas no cartão já fazem parte da
   * fatura e não contam de novo.
   */
  affectsCash: boolean;
};

export type ProjectedAgendaItem = AgendaItem & {
  /** Saldo previsto das contas correntes depois deste item; `null` quando não se aplica. */
  balanceAfter: number | null;
};

export type AgendaSources = {
  recurrences: Recurrence[];
  subscriptions: TrackedSubscription[];
  invoices: { card: CreditCard; invoice: CreditCardInvoice }[];
  connectedCards: OpenFinanceCard[];
  closedBills: UnpaidClosedBill[];
};

export const AGENDA_DAYS = 30;

export function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Fixos, assinaturas e faturas com vencimento entre hoje e os próximos
 * `AGENDA_DAYS` dias, em ordem de data.
 *
 * Só seleciona valores que o backend já informa (próxima ocorrência da
 * recorrência, restante da fatura, previsão do cartão conectado). Nenhum
 * saldo é calculado aqui.
 */
export function buildAgenda(
  sources: AgendaSources,
  today: Date = new Date(),
  days: number = AGENDA_DAYS,
): AgendaItem[] {
  const start = localDateKey(today);
  const end = localDateKey(addDays(today, days));
  const inWindow = (date: string | null | undefined): date is string =>
    !!date && date >= start && date <= end;

  const items: AgendaItem[] = [];

  for (const recurrence of sources.recurrences) {
    if (recurrence.status !== 'ACTIVE' || !inWindow(recurrence.nextOccurrence)) continue;
    const description = recurrence.description?.trim();
    items.push({
      id: `recurrence:${recurrence.id}`,
      date: recurrence.nextOccurrence,
      title: description || (recurrence.type === 'INCOME' ? 'Receita fixa' : 'Despesa fixa'),
      detail: 'Fixo',
      amount: recurrence.amount,
      currency: recurrence.currency,
      kind: recurrence.type === 'INCOME' ? 'income' : 'expense',
      estimated: false,
      accountId: recurrence.accountId,
      affectsCash: true,
    });
  }

  for (const subscription of sources.subscriptions) {
    if (!inWindow(subscription.nextChargeDate)) continue;
    items.push({
      id: `subscription:${subscription.id}`,
      date: subscription.nextChargeDate,
      title: subscription.description,
      detail: subscription.accountLabel,
      amount: subscription.amount,
      currency: subscription.currency,
      kind: 'expense',
      estimated: true,
      accountId: null,
      affectsCash: subscription.source !== 'CARD',
    });
  }

  for (const { card, invoice } of sources.invoices) {
    if (!inWindow(invoice.dueDate)) continue;
    items.push({
      id: `invoice:${invoice.id}`,
      date: invoice.dueDate,
      title: `Fatura ${card.name}`,
      detail: card.issuer,
      amount: invoice.remainingAmount,
      currency: invoice.currency,
      kind: 'bill',
      estimated: false,
      accountId: null,
      affectsCash: true,
    });
  }

  for (const { card, bill, remaining } of sources.closedBills) {
    if (!inWindow(bill.dueDate)) continue;
    items.push({
      id: `closed-bill:${bill.id}`,
      date: bill.dueDate,
      title: `Fatura ${card.bankName}`,
      detail: 'Fechada',
      amount: remaining,
      currency: bill.currency ?? card.currency ?? 'BRL',
      kind: 'bill',
      estimated: false,
      accountId: null,
      affectsCash: true,
    });
  }

  for (const card of sources.connectedCards) {
    if (!inWindow(card.nextDueDate)) continue;
    const month = card.nextCycle ?? card.nextDueDate?.slice(0, 7);
    const forecast = card.forecasts?.find((item) => item.month === month);
    // O saldo em aberto já inclui a fatura fechada, listada acima.
    const hasClosedBill = sources.closedBills.some((item) => item.card.id === card.id);
    const amount = forecast?.total ?? (hasClosedBill ? null : card.openBalance);
    if (amount == null) continue;
    items.push({
      id: `connected:${card.id}`,
      date: card.nextDueDate,
      title: `Fatura ${card.bankName}`,
      detail: forecast?.estimated ? 'Estimativa' : 'Open Finance',
      amount,
      currency: forecast?.currency ?? card.currency ?? 'BRL',
      kind: 'bill',
      estimated: forecast?.estimated ?? false,
      accountId: null,
      affectsCash: true,
    });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

function toCents(value: number) {
  return Math.round(value * 100);
}

/**
 * Saldo previsto das contas correntes ativas, aplicando cada item da agenda
 * em ordem de data. Fica fora: itens que não mexem no caixa, moedas
 * diferentes de BRL e recorrências de contas que não são correntes.
 */
export function projectAgendaBalance(
  items: AgendaItem[],
  checkingBalance: number,
  checkingAccountIds: ReadonlySet<string>,
): ProjectedAgendaItem[] {
  let cents = toCents(checkingBalance);

  return items.map((item) => {
    const counts =
      item.affectsCash &&
      item.currency === 'BRL' &&
      (item.accountId === null || checkingAccountIds.has(item.accountId));

    if (!counts) return { ...item, balanceAfter: null };

    cents += item.kind === 'income' ? toCents(item.amount) : -toCents(item.amount);
    return { ...item, balanceAfter: cents / 100 };
  });
}
