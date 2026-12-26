import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { desktopFont } from '@/components/desktop/desktop-theme';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { formatCurrency, formatRecurrenceDate } from '@/components/recurrences/recurrence-utils';
import type { LegacyColors } from '@/constants/design-tokens';
import { mobileFont, mobileRadius } from '@/constants/mobile-theme';
import { useFeedback } from '@/contexts/feedback-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useLegacyThemedStyles } from '@/contexts/theme-context';
import { usePrivacy } from '@/contexts/privacy-context';
import {
  getTrackedSubscriptions, removeTrackedSubscription, type TrackedSubscription,
} from '@/services/tracked-subscriptions-api';
import { maskMoney } from '@/utils/privacy';
import { isInterruptedSubscription, summarizeRecurrences, sumMonthlySubscriptions } from '@/utils/recurrence-summary';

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

export function TrackedSubscriptionsSection({ tracked, desktop = false }: {
  tracked: ReturnType<typeof useTrackedSubscriptions>;
  desktop?: boolean;
}) {
  const font = { fontFamily: desktop ? desktopFont : mobileFont };
  const { styles } = useLegacyThemedStyles(makeStyles);
  const { hidden } = usePrivacy();
  const { recurrences, loading: loadingManual, error: manualError } = useRecurrences();
  const { subscriptions, loaded, unavailable, stopTracking } = tracked;

  const { monthlyExpenseTotal } = summarizeRecurrences(recurrences);
  const total = sumMonthlySubscriptions(monthlyExpenseTotal, subscriptions);
  const loading = (loadingManual && recurrences.length === 0) || (!loaded && !unavailable);
  const partial = !!manualError || unavailable;

  return (
    <View style={styles.section}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={[styles.title, font]}>Total mensal dos fixos</Text>
        <Text accessibilityLiveRegion="polite" style={[styles.total, font]}>
          {loading ? 'Calculando…' : maskMoney(formatCurrency(total, 'BRL'), hidden)}
        </Text>
        <Text style={[styles.meta, font]}>
          {partial ? 'Estimativa parcial com os dados disponíveis' : 'Estimativa em reais de cobranças mensais ativas'}
        </Text>
      </View>
      {subscriptions.length > 0 ? (
        <Text accessibilityRole="header" style={[styles.title, font]}>Acompanhadas pelo Open Finance</Text>
      ) : null}
      {unavailable ? (
        <InlineFeedback variant="warning" message="Não foi possível atualizar as cobranças." />
      ) : null}
      {subscriptions.map((item) => (
        <View key={item.id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.identity}>
              <Text style={[styles.title, font]}>{item.description}</Text>
              <Text style={[styles.meta, font]}>
                {item.accountLabel} · {item.source === 'CARD' ? 'Cartão' : 'Conta'}
              </Text>
            </View>
            <Text style={[styles.amount, font]}>
              {maskMoney(formatCurrency(item.amount, item.currency), hidden)}
            </Text>
          </View>
          {isInterruptedSubscription(item) ? (
            <Text style={[styles.meta, font]}>Sem cobrança recente, fora do total</Text>
          ) : (
            <Text style={[styles.next, font]}>Próxima prevista · {formatRecurrenceDate(item.nextChargeDate)}</Text>
          )}
          <Text style={[styles.meta, font]}>Última cobrança · {formatRecurrenceDate(item.lastChargeDate)}</Text>
          {!item.sourceAvailable ? <Text style={[styles.meta, font]}>Cobranças ainda não atualizadas</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => void stopTracking(item.id)} style={styles.button}>
            <Text style={[styles.action, font]}>Parar de acompanhar</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: LegacyColors) => StyleSheet.create({
  section: { gap: 12, marginBottom: 16 },
  card: { padding: 16, gap: 8, borderRadius: mobileRadius.medium, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  total: { color: colors.primary, fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  identity: { flex: 1, gap: 4 },
  amount: { color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  next: { color: colors.primary, fontWeight: '600', fontVariant: ['tabular-nums'] },
  title: { color: colors.text, fontFamily: mobileFont, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontFamily: mobileFont },
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  action: { color: colors.primary, fontFamily: mobileFont, fontWeight: '700' },
});
