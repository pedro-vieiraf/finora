import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { monthOffsetFromKey } from '@/utils/financial-summary';

export type TransactionsShortcutType = 'INCOME' | 'EXPENSE';

/** Rota de Transações já filtrada. `at` diferencia cada toque, pois a aba continua montada. */
export function transactionsShortcut(type: TransactionsShortcutType, month: Date) {
  const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  return { pathname: '/transactions', params: { type, month: key, at: String(Date.now()) } } as const;
}

/** Rota de Transações com a busca feita no topo do computador. */
export function transactionsSearch(query: string) {
  return { pathname: '/transactions', params: { query, at: String(Date.now()) } } as const;
}

/** Aplica uma vez o filtro pedido pela rota; depois a pessoa muda os filtros livremente. */
export function useTransactionsShortcut(
  apply: (type: TransactionsShortcutType, monthOffset: number) => void,
  search?: (query: string) => void,
) {
  const { type, month, query, at } =
    useLocalSearchParams<{ type?: string; month?: string; query?: string; at?: string }>();
  const [appliedAt, setAppliedAt] = useState<string>();
  if (!at || at === appliedAt) return;
  setAppliedAt(at);
  if (query) search?.(query);
  else if (type === 'INCOME' || type === 'EXPENSE') apply(type, monthOffsetFromKey(month));
}
