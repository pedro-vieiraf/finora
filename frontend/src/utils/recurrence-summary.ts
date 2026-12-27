import type {
  RecurrenceFrequency,
  RecurrenceStatus,
  RecurrenceType,
} from '@/services/recurrences-api';

export type RecurrenceStatusFilter = 'all' | RecurrenceStatus;

export type SummarizableRecurrence = {
  amount: number;
  currency: string;
  type: RecurrenceType;
  description: string | null;
  accountId: string;
  categoryId: string | null;
  frequency: RecurrenceFrequency;
  nextOccurrence: string;
  status: RecurrenceStatus;
};

export type RecurrenceFilters = {
  query: string;
  status: RecurrenceStatusFilter;
  accountNameById: ReadonlyMap<string, string>;
};

export type RecurrenceSummary = {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  monthlyExpenseTotal: number;
  monthlyExpenseCount: number;
  upcomingCount: number;
  upcomingWindowDays: number;
};

export const UPCOMING_WINDOW_DAYS = 30;

function parseIsoLocalDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

function addDays(date: Date, days: number) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    12,
  );
}

function compareRecurrences(
  first: SummarizableRecurrence,
  second: SummarizableRecurrence,
) {
  if (first.status !== second.status) {
    return first.status === 'ACTIVE' ? -1 : 1;
  }

  const byNextOccurrence = first.nextOccurrence.localeCompare(
    second.nextOccurrence,
  );

  if (byNextOccurrence !== 0) {
    return byNextOccurrence;
  }

  return (first.description ?? '').localeCompare(
    second.description ?? '',
    'pt-BR',
  );
}

export function filterRecurrences<T extends SummarizableRecurrence>(
  recurrences: T[],
  { query, status, accountNameById }: RecurrenceFilters,
) {
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');

  return recurrences
    .filter((recurrence) => {
      if (status !== 'all' && recurrence.status !== status) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const accountName = accountNameById.get(recurrence.accountId) ?? '';
      const searchable = `${recurrence.description ?? ''} ${accountName}`;

      return searchable
        .toLocaleLowerCase('pt-BR')
        .includes(normalizedQuery);
    })
    .sort(compareRecurrences);
}

export function summarizeRecurrences(
  recurrences: SummarizableRecurrence[],
  today = new Date(),
): RecurrenceSummary {
  const active = recurrences.filter(
    (recurrence) => recurrence.status === 'ACTIVE',
  );

  // Apenas despesas mensais em BRL entram no valor recorrente mensal. Outras
  // frequências exigiriam estimativas e moedas diferentes não são somáveis.
  const monthlyExpenses = active.filter(
    (recurrence) =>
      recurrence.frequency === 'MONTHLY' &&
      recurrence.type === 'EXPENSE' &&
      recurrence.currency === 'BRL',
  );

  const monthlyCents = monthlyExpenses.reduce(
    (total, recurrence) => total + Math.round(recurrence.amount * 100),
    0,
  );

  const windowStart = startOfLocalDay(today);
  const windowEnd = addDays(windowStart, UPCOMING_WINDOW_DAYS);

  const upcomingCount = active.filter((recurrence) => {
    const nextOccurrence = parseIsoLocalDate(recurrence.nextOccurrence);

    return (
      nextOccurrence !== null &&
      nextOccurrence >= windowStart &&
      nextOccurrence <= windowEnd
    );
  }).length;

  return {
    totalCount: recurrences.length,
    activeCount: active.length,
    inactiveCount: recurrences.length - active.length,
    monthlyExpenseTotal: monthlyCents / 100,
    monthlyExpenseCount: monthlyExpenses.length,
    upcomingCount,
    upcomingWindowDays: UPCOMING_WINDOW_DAYS,
  };
}

type TrackedCharge = { amount: number; currency: string; nextChargeDate: string; sourceAvailable: boolean };

/** Folga para o banco confirmar a cobrança antes de considerá-la interrompida. */
const CHARGE_GRACE_DAYS = 10;

/** A cobrança esperada não veio. Sem dados atualizados do banco, nada é concluído. */
export function isInterruptedSubscription(
  { nextChargeDate, sourceAvailable }: Pick<TrackedCharge, 'nextChargeDate' | 'sourceAvailable'>,
  today = new Date(),
) {
  const expected = parseIsoLocalDate(nextChargeDate);
  return sourceAvailable && expected !== null
    && addDays(expected, CHARGE_GRACE_DAYS) < startOfLocalDay(today);
}

export function countTrackedSubscriptions(tracked: readonly TrackedCharge[], today = new Date()) {
  const windowStart = startOfLocalDay(today);
  const windowEnd = addDays(windowStart, UPCOMING_WINDOW_DAYS);

  return {
    active: tracked.filter((charge) => !isInterruptedSubscription(charge, today)).length,
    upcoming: tracked.filter(({ nextChargeDate }) => {
      const expected = parseIsoLocalDate(nextChargeDate);
      return expected !== null && expected >= windowStart && expected <= windowEnd;
    }).length,
  };
}

export function sumMonthlySubscriptions(
  manualTotal: number,
  tracked: readonly TrackedCharge[],
  today = new Date(),
): number {
  return tracked.filter((charge) => !isInterruptedSubscription(charge, today)).reduce(
    (cents, charge) => cents + (charge.currency === 'BRL' ? Math.round(charge.amount * 100) : 0),
    Math.round(manualTotal * 100),
  ) / 100;
}

type ListedCharge = TrackedCharge & { description: string; accountLabel: string };

/** Regra manual ou cobrança do Open Finance, na mesma lista. */
export type FixedItem<R, C> = { active: boolean; date: string }
  & ({ rule: R; charge?: undefined } | { charge: C; rule?: undefined });

/** Todos os fixos pela próxima data. Regras inativas e cobranças interrompidas ficam no fim. */
export function listFixedItems<R extends SummarizableRecurrence, C extends ListedCharge>(
  recurrences: R[],
  charges: readonly C[],
  filters: RecurrenceFilters,
  today = new Date(),
): FixedItem<R, C>[] {
  const query = filters.query.trim().toLocaleLowerCase('pt-BR');
  const rules = filterRecurrences(recurrences, filters).map((rule): FixedItem<R, C> =>
    ({ rule, active: rule.status === 'ACTIVE', date: rule.nextOccurrence }));
  const listed = charges
    .map((charge): FixedItem<R, C> & { charge: C } =>
      ({ charge, active: !isInterruptedSubscription(charge, today), date: charge.nextChargeDate }))
    .filter(({ charge, active }) =>
      (filters.status === 'all' || active === (filters.status === 'ACTIVE'))
      && `${charge.description} ${charge.accountLabel}`.toLocaleLowerCase('pt-BR').includes(query));

  return [...rules, ...listed].sort((first, second) =>
    Number(second.active) - Number(first.active) || first.date.slice(0, 10).localeCompare(second.date.slice(0, 10)));
}
