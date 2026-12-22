import { StyleSheet, View } from 'react-native';

import { CurrencyInput } from '@/components/currency-input';
import DatePickerField from '@/components/date-picker-field';
import { AppText } from '@/components/ui/app-text';
import { icon, money, useMoney } from '@/components/ui/finance';
import { FormHint, FormInput, FormLabel, FormModal, FormNote, useInputStyle } from '@/components/ui/form-modal';
import { FilterChips } from '@/components/ui/search-field';
import { space } from '@/constants/design-tokens';
import { useCreditCardPurchaseForm } from '@/hooks/use-credit-card-purchase-form';
import type { CreditCard } from '@/services/credit-cards-api';
import type { CreditCardPurchase } from '@/services/credit-card-purchases-api';
import {
  MAX_INSTALLMENT_DIGITS,
  parseInstallmentCount,
  type CreditCardPurchaseModality,
} from '@/utils/credit-card-purchase-form';

const MODALITY_OPTIONS: { label: string; value: CreditCardPurchaseModality }[] = [
  { label: 'À vista', value: 'single' },
  { label: 'Parcelada', value: 'installments' },
];

type MobileCreditCardPurchaseFormModalProps = {
  card: CreditCard;
  onClose: () => void;
  onCreated?: (purchase: CreditCardPurchase) => void | Promise<void>;
};

/** Formulário mobile de nova compra no cartão. */
export function MobileCreditCardPurchaseFormModal({ card, onClose, onCreated }: MobileCreditCardPurchaseFormModalProps) {
  const inputStyle = useInputStyle();
  const mask = useMoney();
  const { form, updateField, saving, formError, save } = useCreditCardPurchaseForm({ card, onClose, onCreated });
  const isInstallments = form.modality === 'installments';
  const installmentCount = parseInstallmentCount(form.installmentCount);

  return (
    <FormModal
      visible
      title="Nova compra"
      error={formError}
      saving={saving}
      submitLabel="Registrar compra"
      submitIcon={icon('cart.badge.plus', 'add_shopping_cart')}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <AppText variant="label" tone="secondary" style={styles.context}>
        {card.name} · disponível {mask(money(card.availableLimit))}
      </AppText>

      <FormLabel>Descrição</FormLabel>
      <FormInput
        accessibilityLabel="Descrição da compra"
        value={form.description}
        onChangeText={(value) => updateField('description', value)}
        placeholder="Ex.: Mercado do mês"
        autoCapitalize="sentences"
        maxLength={120}
        returnKeyType="next"
        editable={!saving}
      />

      <FormLabel>Valor total</FormLabel>
      <CurrencyInput
        accessibilityLabel="Valor total da compra em reais"
        style={[inputStyle, styles.numeric]}
        value={form.amount}
        onChangeValue={(value) => updateField('amount', value)}
        returnKeyType="next"
        editable={!saving}
      />

      <FormLabel>Data da compra</FormLabel>
      <View style={styles.field}>
        <DatePickerField
          value={form.purchaseDate}
          onChange={(value) => updateField('purchaseDate', value)}
          accessibilityLabel="Data da compra"
        />
      </View>

      <FormLabel>Pagamento</FormLabel>
      <FilterChips
        options={MODALITY_OPTIONS}
        value={form.modality}
        onChange={(modality) => {
          if (!saving) updateField('modality', modality);
        }}
        style={styles.field}
      />

      {isInstallments ? (
        <>
          <FormLabel>Parcelas</FormLabel>
          <FormInput
            accessibilityLabel="Quantidade de parcelas"
            style={styles.numeric}
            value={form.installmentCount}
            onChangeText={(value) =>
              updateField('installmentCount', value.replace(/\D/g, '').slice(0, MAX_INSTALLMENT_DIGITS))
            }
            placeholder="Ex.: 6"
            keyboardType="number-pad"
            maxLength={MAX_INSTALLMENT_DIGITS}
            editable={!saving}
          />
          <FormHint>
            {installmentCount && installmentCount >= 2 ? `${installmentCount} parcelas. ` : ''}
            Entre 2 e 99. Os valores de cada parcela aparecem depois de registrar.
          </FormHint>
        </>
      ) : null}

      <FormNote>
        A compra ocupa o limite e entra nas faturas. O saldo da conta só diminui quando você paga a fatura.
      </FormNote>
    </FormModal>
  );
}

const styles = StyleSheet.create({
  context: { marginBottom: space.lg },
  field: { marginBottom: space.lg },
  numeric: { fontVariant: ['tabular-nums'] },
});
