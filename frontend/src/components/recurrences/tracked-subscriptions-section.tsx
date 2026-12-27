import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { desktopFont } from '@/components/desktop/desktop-theme';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { formatCurrency } from '@/components/recurrences/recurrence-utils';
import type { LegacyColors } from '@/constants/design-tokens';
import { mobileRadius } from '@/constants/mobile-theme';
import { useFeedback } from '@/contexts/feedback-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useLegacyThemedStyles } from '@/contexts/theme-context';
import { usePrivacy } from '@/contexts/privacy-context';
import {
  getTrackedSubscriptions, removeTrackedSubscription, type TrackedSubscription,
} from '@/services/tracked-subscriptions-api';
import { maskMoney } from '@/utils/privacy';
import { summarizeRecurrences, sumMonthlySubscriptions } from '@/utils/recurrence-summary';

/** Cobranças recorrentes que o Open Finance acompanha, recarregadas ao focar a tela. */
export function useTrackedSubscriptions() {
  const { showToast } = useFeedback();
  const [subscriptions, setSubscriptions] = useState<TrackedSubscription[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSubscriptions(await getTrackedSubscriptions());
      setLoaded(true);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  async function stopTracking(id: string) {
    try {
      await removeTrackedSubscription(id);
      setSubscriptions((current) => current.filter((subscription) => subscription.id !== id));
    } catch {
      showToast({ variant: 'error', title: 'Não foi possível parar de acompanhar' });
    }
  }

  return { subscriptions, loaded, unavailable, refresh, stopTracking };
}

/** Total mensal dos fixos no computador. */
export function FixedTotalCard({ tracked }: { tracked: ReturnType<typeof useTrackedSubscriptions> }) {
  const { styles } = useLegacyThemedStyles(makeStyles);
  const { hidden } = usePrivacy();
  const { recurrences, loading: loadingManual, error: manualError } = useRecurrences();
  const { subscriptions, loaded, unavailable } = tracked;

  const { monthlyExpenseTotal } = summarizeRecurrences(recurrences);
  const total = sumMonthlySubscriptions(monthlyExpenseTotal, subscriptions);
  const loading = (loadingManual && recurrences.length === 0) || (!loaded && !unavailable);
  const partial = !!manualError || unavailable;

  return (
    <View style={styles.section}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Total mensal dos fixos</Text>
        <Text accessibilityLiveRegion="polite" style={styles.total}>
          {loading ? 'Calculando…' : maskMoney(formatCurrency(total, 'BRL'), hidden)}
        </Text>
        <Text style={styles.meta}>
          {partial ? 'Estimativa parcial com os dados disponíveis' : 'Estimativa em reais de cobranças mensais ativas'}
        </Text>
      </View>
      {unavailable ? (
        <InlineFeedback variant="warning" message="Não foi possível atualizar as cobranças." />
      ) : null}
    </View>
  );
}

const makeStyles = (colors: LegacyColors) => StyleSheet.create({
  section: { gap: 12, marginBottom: 16 },
  card: { padding: 16, gap: 8, borderRadius: mobileRadius.medium, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  total: { color: colors.primary, fontFamily: desktopFont, fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  title: { color: colors.text, fontFamily: desktopFont, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontFamily: desktopFont },
});
