import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { recurrenceDescription } from '@/components/recurrences/recurrence-utils';
import { useRecurrences } from '@/contexts/recurrences-context';
import { getTrackedSubscriptions, type TrackedSubscription } from '@/services/tracked-subscriptions-api';
import { getUpcomingCommitments, mergeUpcomingSubscriptions } from '@/utils/upcoming-commitments';

export function useUpcomingCommitments() {
  const { recurrences, loading, error, refreshRecurrences } = useRecurrences();
  const [subscriptions, setSubscriptions] = useState<TrackedSubscription[]>([]);
  const [subscriptionsLoading, setSubscriptionsLoading] = useState(true);
  const [subscriptionsError, setSubscriptionsError] = useState<string | null>(null);

  const refreshSubscriptions = useCallback(async () => {
    setSubscriptionsLoading(true);
    try {
      setSubscriptions(await getTrackedSubscriptions());
      setSubscriptionsError(null);
    } catch {
      setSubscriptionsError('Não foi possível atualizar as assinaturas do Open Finance.');
    } finally {
      setSubscriptionsLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refreshSubscriptions();
  }, [refreshSubscriptions]));

  const commitments = useMemo(() => {
    const manual = getUpcomingCommitments(recurrences).map((recurrence) => ({
      id: recurrence.id,
      description: recurrenceDescription(recurrence),
      dueDate: recurrence.nextOccurrence,
      amount: recurrence.amount,
      currency: recurrence.currency,
      frequency: recurrence.frequency,
    }));
    return mergeUpcomingSubscriptions(manual, subscriptions);
  }, [recurrences, subscriptions]);

  async function refresh() {
    await Promise.all([refreshRecurrences(), refreshSubscriptions()]);
  }

  return {
    commitments,
    loading: loading || subscriptionsLoading,
    error: error ?? subscriptionsError,
    refresh,
  };
}
