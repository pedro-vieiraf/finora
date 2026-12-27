import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { SecondaryButton } from '@/components/ui/finance';
import { radius, space } from '@/constants/design-tokens';
import { useFeedback } from '@/contexts/feedback-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useTransactions } from '@/contexts/transactions-context';
import { createCategory, getCategories } from '@/services/categories-api';
import type { Transaction } from '@/services/transactions-api';
import { BILL_PAYMENT_LABEL, describesBillPayment, isBillPaymentCategory } from '@/utils/card-spending';

export function MarkBillPayment({ debit, onDone }: { debit: Transaction; onDone: () => void }) {
  const { updateImportedTransactionDetails } = useTransactions();
  const { colors } = useAppTheme();
  const { showToast } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  // A maioria das despesas não é fatura: só pergunta de cara quando o texto do banco indica.
  const [open, setOpen] = useState(!debit.categoryId && describesBillPayment(debit.description));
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

  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} hitSlop={8} style={styles.link}>
        <AppText variant="labelStrong" tone="primary">É o pagamento de uma fatura?</AppText>
      </Pressable>
    );
  }

  return (
    <View style={[styles.panel, { borderColor: colors.border }]}>
      <AppText variant="bodyStrong">É o pagamento de uma fatura?</AppText>
      <AppText variant="label" tone="secondary">
        Ele não entra nas despesas, porque as compras no cartão já entram. Para voltar a contar este
        lançamento, escolha outra categoria.
      </AppText>
      <SecondaryButton
        label={saving ? 'Salvando' : 'Marcar como pagamento de fatura'}
        disabled={saving}
        onPress={() => void mark()}
      />
      {error ? (
        <AppText accessibilityRole="alert" variant="label" tone="expense">
          Não foi possível marcar agora. Tente novamente.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', marginBottom: space.lg },
  panel: {
    alignItems: 'flex-start', gap: space.sm, marginBottom: space.lg, padding: space.md,
    borderWidth: 1, borderRadius: radius.md,
  },
});
