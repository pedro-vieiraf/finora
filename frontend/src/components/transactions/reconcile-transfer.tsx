import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { AppText } from '@/components/ui/app-text';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useTransactions } from '@/contexts/transactions-context';
import type { Account } from '@/services/accounts-api';
import { reconcileBankTransfer, type Transaction } from '@/services/transactions-api';
import { maskMoney } from '@/utils/privacy';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

function bankDay(timestamp: string) {
  const parts = dateFormatter.formatToParts(new Date(timestamp));
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(value('year'), value('month') - 1, value('day'));
}

export function ReconcileTransfer({ debit, accounts, onDone }: {
  debit: Transaction;
  accounts: Account[];
  onDone: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { transactions, refreshTransactions } = useTransactions();
  const { showToast } = useFeedback();
  const { hidden } = usePrivacy();
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const candidates = transactions.filter((credit) =>
    credit.source === 'OPEN_FINANCE' && credit.type === 'INCOME' && !credit.pending
    && credit.accountId !== debit.accountId && credit.currency === debit.currency
    && credit.amount === debit.amount
    && Math.abs(bankDay(credit.timestamp) - bankDay(debit.timestamp)) <= 86_400_000,
  );
  if (candidates.length === 0) return null;

  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name ?? 'Outra conta';
  const amount = maskMoney(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: debit.currency })
    .format(debit.amount), hidden);

  async function reconcile(selectedCredit: Transaction) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await reconcileBankTransfer(debit.id, selectedCredit.id);
      await refreshTransactions({ silent: true }).catch(() => undefined);
      showToast({ variant: 'success', title: 'Transferência interna registrada' });
      onDone();
    } catch {
      setError('Não foi possível conciliar agora. Atualize o extrato e tente novamente.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.panel}>
      <AppText variant="bodyStrong">Transferência entre minhas contas?</AppText>
      <AppText variant="label" tone="secondary">Escolha a entrada correspondente.</AppText>
      {candidates.map((credit) => (
        <Pressable
          key={credit.id}
          accessibilityRole="button"
          onPress={() => { setError(null); setSelected(credit); }}
          style={({ pressed }) => [styles.option, pressed && styles.pressed]}
        >
          <View style={styles.details}>
            <AppText variant="bodyMedium" numberOfLines={1}>{accountName(credit.accountId)}</AppText>
            <AppText variant="label" tone="secondary" numberOfLines={1}>
              {credit.customDescription || credit.description || 'Entrada'} · {dateFormatter.format(new Date(credit.timestamp))}
            </AppText>
          </View>
          <AppText variant="bodyMedium" numeric>{amount}</AppText>
        </Pressable>
      ))}
      {selected ? (
        <ConfirmDialog
          visible
          tone="primary"
          title="Conciliar transferência?"
          message={`${amount} de ${accountName(debit.accountId)} para ${accountName(selected.accountId)}.`}
          confirmLabel="Conciliar"
          loading={saving}
          error={error}
          onConfirm={() => void reconcile(selected)}
          onCancel={() => setSelected(null)}
        />
      ) : null}
    </View>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    panel: {
      marginBottom: space.lg,
      padding: space.md,
      gap: space.sm,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: layout.touchTarget,
      padding: space.md,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
    },
    details: { flex: 1, minWidth: 0, gap: 2 },
    pressed: { opacity: 0.75 },
  });
}
