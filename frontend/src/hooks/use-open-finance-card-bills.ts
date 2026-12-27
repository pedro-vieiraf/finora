import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  getOpenFinanceCardBills,
  type OpenFinanceCard,
} from '@/services/open-finance-card-bills-api';

export function useOpenFinanceCardBills() {
  const [cards, setCards] = useState<OpenFinanceCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setCards(await getOpenFinanceCardBills());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return { cards, loading, error, refresh };
}
