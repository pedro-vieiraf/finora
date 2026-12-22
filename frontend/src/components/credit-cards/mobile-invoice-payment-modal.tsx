import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { CurrencyInput } from '@/components/currency-input';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import { icon, money, useMoney } from '@/components/ui/finance';
import { FormHint, FormLabel, FormModal, FormNote, OptionList, useInputStyle } from '@/components/ui/form-modal';
import { radius, space, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { useInvoicePaymentForm } from '@/hooks/use-invoice-payment-form';
import type {
  CreditCardInvoice,
  CreditCardPayment,
  CreditCardPaymentResult,
} from '@/services/credit-card-invoices-api';

type MobileInvoicePaymentModalProps = {
  cardId: string;
  cardName: string;
  invoice: CreditCardInvoice;
  onClose: () => void;
  onConfirmed: (result: CreditCardPaymentResult) => void;
  onInvoiceUpdated: (invoice: CreditCardInvoice, payments: CreditCardPayment[]) => void;
};

/** Formulário mobile de pagamento parcial ou integral de fatura. */
export function MobileInvoicePaymentModal({
  cardId,
  cardName,
  invoice,
  onClose,
  onConfirmed,
  onInvoiceUpdated,
}: MobileInvoicePaymentModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inputStyle = useInputStyle();
  const mask = useMoney();
  const { form, updateField, payFullAmount, activeAccounts, accountsLoading, accountsError, saving, formError, save } =
    useInvoicePaymentForm({ cardId, invoice, onClose, onConfirmed, onInvoiceUpdated });

  const noActiveAccounts = !accountsLoading && activeAccounts.length === 0;

  return (
    <FormModal
      visible
      title="Pagar fatura"
      error={formError}
      saving={saving}
      submitLabel="Pagar fatura"
      submitIcon={icon('checkmark', 'check')}
      submitDisabled={noActiveAccounts || accountsLoading}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <AppText variant="label" tone="secondary" style={styles.context}>
        {cardName}
      </AppText>

      <View style={styles.summary}>
        <AppText variant="label" tone="secondary">Falta pagar</AppText>
        <AppText variant="amount" tone="debt" numeric numberOfLines={1} adjustsFontSizeToFit>
          {mask(money(invoice.remainingAmount))}
        </AppText>
        <AppText variant="label" tone="secondary" numeric>
          Total {mask(money(invoice.totalAmount))} · pago {mask(money(invoice.paidAmount))}
        </AppText>
      </View>

      <View style={styles.labelRow}>
        <FormLabel>Valor do pagamento</FormLabel>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pagar integralmente o saldo restante"
          disabled={saving}
          onPress={payFullAmount}
          hitSlop={8}
        >
          <AppText variant="labelStrong" tone="primary">Pagar tudo</AppText>
        </Pressable>
      </View>
      <CurrencyInput
        accessibilityLabel="Valor do pagamento em reais"
        style={[inputStyle, styles.numeric]}
        value={form.amount}
        onChangeValue={(value) => updateField('amount', value)}
        returnKeyType="done"
        editable={!saving}
      />
      <FormHint>Maior que zero e até o valor que falta pagar.</FormHint>

      <FormLabel>Pagar com a conta</FormLabel>
      {accountsLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.primary} />
          <AppText variant="label" tone="secondary">Carregando contas</AppText>
        </View>
      ) : noActiveAccounts ? (
        <InlineFeedback
          variant="warning"
          title="Nenhuma conta ativa"
          message="Ative ou cadastre uma conta para registrar o pagamento."
          style={styles.block}
        />
      ) : (
        <OptionList
          options={activeAccounts.map((account) => ({
            value: account.id,
            label: account.name,
            detail: `Saldo ${mask(money(account.balance))}`,
          }))}
          value={form.accountId}
          onChange={(accountId) => updateField('accountId', accountId)}
          disabled={saving}
        />
      )}

      {accountsError ? (
        <InlineFeedback
          variant="warning"
          title="Contas desatualizadas"
          message={`${accountsError} Atualize a página antes de pagar.`}
          style={styles.block}
        />
      ) : null}

      <FormNote>O pagamento reduz o saldo da conta escolhida. As compras já aparecem como despesas.</FormNote>
    </FormModal>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    context: { marginBottom: space.lg },
    summary: {
      marginBottom: space.lg,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: colors.debtSoft,
      gap: space.xs,
    },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    numeric: { fontVariant: ['tabular-nums'] },
    loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.lg },
    block: { marginBottom: space.lg },
  });
}
