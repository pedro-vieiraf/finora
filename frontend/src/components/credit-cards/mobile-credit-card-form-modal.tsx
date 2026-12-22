import { StyleSheet, View } from 'react-native';

import { CurrencyInput } from '@/components/currency-input';
import { AppText } from '@/components/ui/app-text';
import { ICONS, icon } from '@/components/ui/finance';
import { FormHint, FormInput, FormLabel, FormModal, useInputStyle } from '@/components/ui/form-modal';
import { space } from '@/constants/design-tokens';
import { useCreditCardForm } from '@/hooks/use-credit-card-form';
import type { CreditCard } from '@/services/credit-cards-api';
import { CREDIT_CARD_CURRENCY_LABEL } from '@/utils/credit-card-form';

type MobileCreditCardFormModalProps = {
  mode: 'create' | 'edit';
  card?: CreditCard | null;
  onClose: () => void;
};

const onlyDay = (value: string) => value.replace(/\D/g, '').slice(0, 2);

/** Formulário mobile de criação/edição de cartão. */
export function MobileCreditCardFormModal({ mode, card, onClose }: MobileCreditCardFormModalProps) {
  const inputStyle = useInputStyle();
  const { form, updateField, saving, formError, save, hasInvoices } = useCreditCardForm({ mode, card, onClose });
  const editing = mode === 'edit';

  return (
    <FormModal
      visible
      title={editing ? 'Editar cartão' : 'Novo cartão'}
      error={formError}
      saving={saving}
      submitLabel={editing ? 'Salvar alterações' : 'Criar cartão'}
      submitIcon={editing ? icon('checkmark', 'check') : ICONS.add}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <FormLabel>Nome</FormLabel>
      <FormInput
        accessibilityLabel="Nome ou identificação do cartão"
        value={form.name}
        onChangeText={(value) => updateField('name', value)}
        placeholder="Ex.: Cartão principal"
        autoCapitalize="sentences"
        maxLength={80}
        returnKeyType="next"
        editable={!saving}
      />

      <FormLabel>Banco emissor</FormLabel>
      <FormInput
        accessibilityLabel="Instituição emissora"
        value={form.issuer}
        onChangeText={(value) => updateField('issuer', value)}
        placeholder="Ex.: Banco do Brasil"
        autoCapitalize="words"
        maxLength={80}
        returnKeyType="next"
        editable={!saving}
      />

      <FormLabel>Limite</FormLabel>
      <CurrencyInput
        accessibilityLabel="Limite total em reais"
        style={[inputStyle, styles.numeric]}
        value={form.creditLimit}
        onChangeValue={(value) => updateField('creditLimit', value)}
        returnKeyType="next"
        editable={!saving}
      />
      <FormHint>Não pode ser menor que o valor já comprometido.</FormHint>

      <View style={styles.row}>
        <View style={styles.cell}>
          <FormLabel>Fecha no dia</FormLabel>
          <FormInput
            accessibilityLabel="Dia de fechamento"
            style={styles.numeric}
            value={form.closingDay}
            onChangeText={(value) => updateField('closingDay', onlyDay(value))}
            placeholder="20"
            keyboardType="number-pad"
            maxLength={2}
            editable={!saving}
          />
        </View>
        <View style={styles.cell}>
          <FormLabel>Vence no dia</FormLabel>
          <FormInput
            accessibilityLabel="Dia de vencimento"
            style={styles.numeric}
            value={form.dueDay}
            onChangeText={(value) => updateField('dueDay', onlyDay(value))}
            placeholder="28"
            keyboardType="number-pad"
            maxLength={2}
            editable={!saving}
          />
        </View>
      </View>
      {hasInvoices ? (
        <FormHint warning>Este cartão já tem faturas, então o dia de fechamento não pode mudar.</FormHint>
      ) : (
        <FormHint>Dias entre 1 e 31.</FormHint>
      )}

      <AppText variant="label" tone="secondary" style={styles.currency}>
        Moeda: {CREDIT_CARD_CURRENCY_LABEL}
      </AppText>
    </FormModal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  cell: { flex: 1, minWidth: 0 },
  numeric: { fontVariant: ['tabular-nums'] },
  currency: { marginBottom: space.md },
});
