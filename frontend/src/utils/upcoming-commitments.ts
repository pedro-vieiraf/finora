import type { Recurrence, RecurrenceFrequency } from '@/services/recurrences-api';
import type { TrackedSubscription } from '@/services/tracked-subscriptions-api';

export type UpcomingCommitment = {
  id: string;
  description: string;
  dueDate: string;
  amount: number;
  currency: string;
  frequency: RecurrenceFrequency;
};

export const MAX_UPCOMING_COMMITMENTS = 4;

/** Data local no formato `AAAA-MM-DD`, usando o fuso do aparelho. */
function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function getUpcomingCommitments(
  recurrences: Recurrence[],
  today: Date = new Date(),
  limit: number = MAX_UPCOMING_COMMITMENTS,
): Recurrence[] {
  const todayKey = localDateKey(today);
  const safeLimit =
    Number.isFinite(limit) && limit >= 0
      ? Math.floor(limit)
      : MAX_UPCOMING_COMMITMENTS;

  return recurrences
    .filter(
      (recurrence) =>
        recurrence.status === 'ACTIVE' &&
        recurrence.type === 'EXPENSE' &&
        recurrence.nextOccurrence >= todayKey,
    )
    .sort((first, second) => {
      if (first.nextOccurrence !== second.nextOccurrence) {
        return first.nextOccurrence < second.nextOccurrence ? -1 : 1;
      }

      return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
    })
    .slice(0, safeLimit);
}


export function mergeUpcomingSubscriptions(
  manual: UpcomingCommitment[],
  subscriptions: TrackedSubscription[],
  today: Date = new Date(),
): UpcomingCommitment[] {
  const todayKey = localDateKey(today);
  const tracked = subscriptions
    .filter((subscription) => subscription.nextChargeDate >= todayKey)
    .map((subscription): UpcomingCommitment => ({
      id: `open-finance:${subscription.id}`,
      description: subscription.description,
      dueDate: subscription.nextChargeDate,
      amount: subscription.amount,
      currency: subscription.currency,
      frequency: 'MONTHLY',
    }));

  return [...manual, ...tracked]
    .sort((first, second) =>
      first.dueDate.localeCompare(second.dueDate) || first.id.localeCompare(second.id),
    )
    .slice(0, MAX_UPCOMING_COMMITMENTS);
}
