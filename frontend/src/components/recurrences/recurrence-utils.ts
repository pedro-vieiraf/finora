import {
  formatIsoDate,
  formatDateParts,
} from '@/utils/date-time';
import type {
  Recurrence,
  RecurrenceFrequency,
} from '@/services/recurrences-api';

export const FREQUENCY_OPTIONS: {
  label: string;
  value: RecurrenceFrequency;
}[] = [
  { label: 'Diária', value: 'DAILY' },
  { label: 'Semanal', value: 'WEEKLY' },
  { label: 'Mensal', value: 'MONTHLY' },
  { label: 'Anual', value: 'YEARLY' },
];

export function frequencyLabel(frequency: RecurrenceFrequency) {
  return (
    FREQUENCY_OPTIONS.find((option) => option.value === frequency)
      ?.label ?? frequency
  );
}

export function recurrenceDescription(recurrence: Pick<Recurrence, 'type' | 'description'>) {
  return (
    recurrence.description?.trim() ||
    (recurrence.type === 'INCOME'
      ? 'Receita recorrente'
      : 'Despesa recorrente')
  );
}

export function formatCurrency(value: number, currency = 'BRL') {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatRecurrenceDate(value: string) {
  return formatIsoDate(value);
}

export function todayDateInput() {
  return formatDateParts(new Date());
}
