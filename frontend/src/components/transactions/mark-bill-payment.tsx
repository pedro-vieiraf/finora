import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { mobileColors, mobileFont, mobileRadius, mobileTouchTarget } from '@/constants/mobile-theme';
import { useFeedback } from '@/contexts/feedback-context';
import { useTransactions } from '@/contexts/transactions-context';
import { createCategory, getCategories } from '@/services/categories-api';
import type { Transaction } from '@/services/transactions-api';
import { BILL_PAYMENT_LABEL, isBillPaymentCategory } from '@/utils/card-spending';

export function MarkBillPayment({ debit, onDone }: { debit: Transaction; onDone: () => void }) {
  const { updateImportedTransactionDetails } = useTransactions();
  const { showToast } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const busy = useRef(false);

  async function mark() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(false);
    try {
      const category = (await getCategories()).find(isBillPaymentCategory)
        ?? await createCategory({ name: BILL_PAYMENT_LABEL });
      await updateImportedTransactionDetails(debit.id, category.id, debit.customDescription ?? null);
      showToast({ variant: 'success', title: 'Marcado como pagamento de fatura' });
      onDone();
    } catch {
      setError(true);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.meta}>
        O pagamento da fatura não entra nas despesas, porque as compras no cartão já entram.
        Para voltar a contar este lançamento, escolha outra categoria.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: saving }}
        disabled={saving}
        onPress={() => void mark()}
        style={({ pressed }) => [styles.button, (pressed || saving) && styles.pressed]}
      >
        <Text style={styles.label}>{saving ? 'Salvando...' : 'Marcar como pagamento de fatura'}</Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>Não foi possível marcar agora. Tente novamente.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    padding: 12, gap: 8, borderWidth: 1, borderColor: mobileColors.border,
    borderRadius: mobileRadius.medium, backgroundColor: mobileColors.surface,
  },
  meta: { color: mobileColors.textSecondary, fontFamily: mobileFont, fontSize: 12 },
  button: {
    alignItems: 'center', justifyContent: 'center', minHeight: mobileTouchTarget,
    borderRadius: mobileRadius.small, backgroundColor: mobileColors.primarySoft,
  },
  label: { color: mobileColors.primary, fontFamily: mobileFont, fontWeight: '700' },
  error: { color: mobileColors.expense, fontFamily: mobileFont, fontSize: 12 },
  pressed: { opacity: 0.75 },
});
