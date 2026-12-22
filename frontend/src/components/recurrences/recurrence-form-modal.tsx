import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import DatePickerField from '@/components/date-picker-field';
import {
  desktopColors,
} from '@/components/desktop/desktop-theme';
import {
  DesktopFormActions,
  DesktopFormField,
  DesktopFormModal,
  DesktopFormSelect,
  desktopFormStyles,
} from '@/components/desktop/forms/desktop-form';
import { CurrencyInput } from '@/components/currency-input';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import {
  FREQUENCY_OPTIONS,
  frequencyLabel,
  todayDateInput,
} from '@/components/recurrences/recurrence-utils';
import { useFeedback } from '@/contexts/feedback-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import type { Account } from '@/services/accounts-api';
import type { Category } from '@/services/categories-api';
import type {
  CreateRecurrenceInput,
  Recurrence,
  RecurrenceFrequency,
  RecurrenceType,
  UpdateRecurrenceInput,
} from '@/services/recurrences-api';
import {
  formatIsoDate,
  parseLocalDate,
  toIsoDate,
} from '@/utils/date-time';
import { ICONS, icon } from '@/components/ui/finance';
import { FormHint, FormInput, FormLabel, FormModal, FormNote, useInputStyle } from '@/components/ui/form-modal';
import { FilterChips } from '@/components/ui/search-field';
import { space } from '@/constants/design-tokens';

type RecurrenceForm = {
  type: RecurrenceType;
  amount: number;
  description: string;
  accountId: string;
  categoryId: string;
  frequency: RecurrenceFrequency;
  startDate: string;
};

type RecurrenceFormModalProps = {
  recurrence?: Recurrence;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaved?: () => void;
  variant?: 'mobile' | 'desktop';
};

const TYPE_OPTIONS: { label: string; value: RecurrenceType }[] = [
  { label: 'Despesa', value: 'EXPENSE' },
  { label: 'Receita', value: 'INCOME' },
];

export function RecurrenceFormModal({
  recurrence,
  accounts,
  categories,
  onClose,
  onSaved,
  variant = 'mobile',
}: RecurrenceFormModalProps) {
  const inputStyle = useInputStyle();
  const { showToast } = useFeedback();
  const { createRecurrence, updateRecurrence } = useRecurrences();
  const isEditing = Boolean(recurrence);
  const isDesktop = variant === 'desktop';

  const [form, setForm] = useState<RecurrenceForm>(() => ({
    type: recurrence?.type ?? 'EXPENSE',
    amount: recurrence?.amount ?? 0,
    description: recurrence?.description ?? '',
    accountId: recurrence?.accountId ?? accounts[0]?.id ?? '',
    categoryId: recurrence?.categoryId ?? '',
    frequency: recurrence?.frequency ?? 'MONTHLY',
    startDate: recurrence?.startDate
      ? formatIsoDate(recurrence.startDate)
      : todayDateInput(),
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [openSelector, setOpenSelector] = useState<
    'account' | 'category' | null
  >(null);
  const savingRef = useRef(false);

  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: account.name,
  }));

  const categoryOptions = [
    ...(isEditing ? [] : [{ value: '', label: 'Sem categoria' }]),
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  const formAccount = accounts.find(
    (account) => account.id === form.accountId,
  );

  function updateForm<K extends keyof RecurrenceForm>(
    key: K,
    value: RecurrenceForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSave() {
    if (savingRef.current) {
      return;
    }

    setFormError(null);

    if (!Number.isFinite(form.amount) || form.amount <= 0) {
      setFormError('Informe um valor maior que zero.');
      return;
    }

    if (!isEditing) {
      if (!form.accountId) {
        setFormError('Selecione uma conta ativa.');
        return;
      }

      const startDate = parseLocalDate(form.startDate);

      if (!startDate) {
        setFormError('Informe uma data inicial válida (DD/MM/AAAA).');
        return;
      }
    }

    setSaving(true);
    savingRef.current = true;

    try {
      if (recurrence) {
        const input: UpdateRecurrenceInput = {
          amount: form.amount,
          description: form.description.trim(),
        };

        // A API não permite remover a categoria; envie apenas quando houver
        // uma categoria selecionada.
        if (form.categoryId) {
          input.categoryId = form.categoryId;
        }

        await updateRecurrence(recurrence.id, input);

        showToast({
          variant: 'success',
          title: isDesktop ? 'Assinatura atualizada' : 'Recorrência atualizada',
          message: 'As próximas ocorrências usarão os novos dados.',
        });
      } else {
        const startDate = parseLocalDate(form.startDate);

        if (!startDate) {
          setFormError('Informe uma data inicial válida (DD/MM/AAAA).');
          return;
        }

        const input: CreateRecurrenceInput = {
          amount: form.amount,
          currency: 'BRL',
          type: form.type,
          description: form.description.trim() || null,
          accountId: form.accountId,
          categoryId: form.categoryId || null,
          frequency: form.frequency,
          startDate: toIsoDate(startDate),
        };

        await createRecurrence(input);

        showToast({
          variant: 'success',
          title: isDesktop ? 'Assinatura criada' : 'Recorrência criada',
          message: 'As ocorrências serão geradas automaticamente.',
        });
      }

      onSaved?.();
      onClose();
    } catch (cause) {
      setFormError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar a recorrência.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const fields = (
    <>
      {isEditing ? (
        <FormNote>
          Tipo, conta, frequência e data inicial não mudam. Para mudar, encerre este fixo e crie outro.
        </FormNote>
      ) : (
        <>
          <FormLabel>Tipo</FormLabel>
          <FilterChips options={TYPE_OPTIONS} value={form.type} onChange={(type) => updateForm('type', type)} style={mobileStyles.field} />
        </>
      )}

      <FormLabel>Valor</FormLabel>
      <CurrencyInput
        value={form.amount}
        onChangeValue={(value) => updateForm('amount', value)}
        style={[inputStyle, mobileStyles.numeric]}
        accessibilityLabel="Valor da recorrência"
      />

      <FormLabel>Descrição</FormLabel>
      <FormInput
        value={form.description}
        onChangeText={(value) => updateForm('description', value)}
        placeholder="Ex.: Aluguel, salário, streaming"
        maxLength={160}
        accessibilityLabel="Descrição da recorrência"
      />

      {isEditing ? null : (
        <>
          <FormLabel>Repete</FormLabel>
          <FilterChips
            options={FREQUENCY_OPTIONS}
            value={form.frequency}
            onChange={(frequency) => updateForm('frequency', frequency)}
            style={mobileStyles.field}
          />

          <FormLabel>Começa em</FormLabel>
          <View style={mobileStyles.field}>
            <DatePickerField
              value={form.startDate}
              onChange={(value) => updateForm('startDate', value)}
              accessibilityLabel="Data inicial da recorrência"
            />
          </View>

          <FormLabel>Conta</FormLabel>
          {accounts.length === 0 ? (
            <FormHint warning>Nenhuma conta ativa disponível.</FormHint>
          ) : (
            <FilterChips
              options={accountOptions}
              value={form.accountId}
              onChange={(accountId) => updateForm('accountId', accountId)}
              style={mobileStyles.field}
            />
          )}
        </>
      )}

      <FormLabel>Categoria</FormLabel>
      <FilterChips
        options={categoryOptions}
        value={form.categoryId}
        onChange={(categoryId) => updateForm('categoryId', categoryId)}
        style={mobileStyles.field}
      />
      {isEditing ? (
        <FormHint>A categoria atual fica se você não escolher outra.</FormHint>
      ) : categories.length === 0 ? (
        <FormHint>Nenhuma categoria cadastrada. Dá para salvar sem categoria.</FormHint>
      ) : null}
    </>
  );

  const desktopFields = (
    <>
      <DesktopFormField
        label="Tipo"
        hint={
          isEditing
            ? 'Tipo, conta, frequência e data inicial não podem ser alterados. Para mudar esses dados, encerre a assinatura e crie outra.'
            : undefined
        }
      >
        <View style={desktopFormStyles.optionRow}>
          {TYPE_OPTIONS.map((option) => {
            const selected = form.type === option.value;
            const typeDisabled = isEditing || saving;

            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: typeDisabled }}
                disabled={typeDisabled}
                onPress={() => {
                  updateForm('type', option.value);
                  setOpenSelector(null);
                }}
                style={({ pressed }) => [
                  desktopFormStyles.optionButton,
                  selected && desktopFormStyles.optionButtonSelected,
                  pressed &&
                    !selected &&
                    !typeDisabled &&
                    desktopFormStyles.optionButtonPressed,
                  typeDisabled && desktopFormStyles.disabled,
                ]}
              >
                <Text
                  style={[
                    desktopFormStyles.optionButtonText,
                    selected && desktopFormStyles.optionButtonTextSelected,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </DesktopFormField>

      <View style={desktopFormStyles.gridRow}>
        <DesktopFormField label="Valor" style={desktopFormStyles.fieldHalf}>
          <CurrencyInput
            value={form.amount}
            onChangeValue={(value) => updateForm('amount', value)}
            style={desktopFormStyles.input}
            accessibilityLabel="Valor da recorrência"
            editable={!saving}
          />
        </DesktopFormField>

        <DesktopFormField
          label="Descrição"
          style={desktopFormStyles.fieldHalf}
        >
          <TextInput
            value={form.description}
            onChangeText={(value) => updateForm('description', value)}
            onFocus={() => setOpenSelector(null)}
            placeholder="Ex.: Aluguel, salário, streaming..."
            placeholderTextColor={desktopColors.textMuted}
            style={desktopFormStyles.input}
            maxLength={160}
            accessibilityLabel="Descrição da recorrência"
            editable={!saving}
          />
        </DesktopFormField>
      </View>

      <View style={desktopFormStyles.gridRow}>
        <DesktopFormField label="Conta" style={desktopFormStyles.fieldHalf}>
          {isEditing ? (
            <View style={desktopFormStyles.readonlyField}>
              <Text
                numberOfLines={1}
                style={desktopFormStyles.readonlyValue}
              >
                {formAccount?.name ?? 'Conta não encontrada'}
              </Text>
            </View>
          ) : accounts.length === 0 ? (
            <Text style={desktopFormStyles.noOptionsText}>
              Nenhuma conta ativa disponível.
            </Text>
          ) : (
            <DesktopFormSelect
              value={form.accountId}
              options={accountOptions}
              onChange={(value) => {
                setOpenSelector(null);
                updateForm('accountId', value);
              }}
              accessibilityLabel="Selecionar conta da assinatura"
              placeholder="Selecione a conta"
              searchPlaceholder="Pesquisar conta..."
              emptyLabel="Nenhuma conta encontrada."
              disabled={saving}
              open={openSelector === 'account'}
              onOpenChange={(open) =>
                setOpenSelector(open ? 'account' : null)
              }
            />
          )}
        </DesktopFormField>

        <DesktopFormField
          label="Categoria"
          hint={
            isEditing
              ? 'A categoria atual é mantida se você não selecionar outra.'
              : undefined
          }
          style={desktopFormStyles.fieldHalf}
        >
          <DesktopFormSelect
            value={form.categoryId}
            options={categoryOptions}
            onChange={(value) => {
              setOpenSelector(null);
              updateForm('categoryId', value);
            }}
            accessibilityLabel="Selecionar categoria da assinatura"
            placeholder="Sem categoria"
            searchPlaceholder="Pesquisar categoria..."
            emptyLabel={
              categories.length === 0
                ? 'Nenhuma categoria cadastrada.'
                : 'Nenhuma categoria encontrada.'
            }
            disabled={saving}
            open={openSelector === 'category'}
            onOpenChange={(open) => setOpenSelector(open ? 'category' : null)}
          />
        </DesktopFormField>
      </View>

      <View style={desktopFormStyles.gridRow}>
        <DesktopFormField
          label="Frequência"
          style={desktopFormStyles.fieldHalf}
        >
          {isEditing ? (
            <View style={desktopFormStyles.readonlyField}>
              <Text style={desktopFormStyles.readonlyValue}>
                {frequencyLabel(form.frequency)}
              </Text>
            </View>
          ) : (
            <View style={desktopFormStyles.chipRow}>
              {FREQUENCY_OPTIONS.map((option) => {
                const selected = form.frequency === option.value;

                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: saving }}
                    disabled={saving}
                    onPress={() => updateForm('frequency', option.value)}
                    style={({ pressed }) => [
                      desktopFormStyles.chip,
                      styles.desktopFrequencyChip,
                      selected && desktopFormStyles.chipSelected,
                      pressed && !selected && desktopFormStyles.chipPressed,
                    ]}
                  >
                    <Text
                      style={[
                        desktopFormStyles.chipText,
                        selected && desktopFormStyles.chipTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </DesktopFormField>

        <DesktopFormField
          label="Data inicial"
          style={desktopFormStyles.fieldHalf}
        >
          {isEditing ? (
            <View style={desktopFormStyles.readonlyField}>
              <Text style={desktopFormStyles.readonlyValue}>
                {form.startDate}
              </Text>
            </View>
          ) : (
            <DatePickerField
              value={form.startDate}
              onChange={(value) => updateForm('startDate', value)}
              accessibilityLabel="Data inicial da recorrência"
              variant="desktop"
            />
          )}
        </DesktopFormField>
      </View>
    </>
  );

  const saveLabel = isEditing
    ? 'Salvar alterações'
    : isDesktop
      ? 'Criar assinatura'
      : 'Criar recorrência';

  if (isDesktop) {
    return (
      <DesktopFormModal
        onClose={onClose}
        closeDisabled={saving}
        eyebrow={isEditing ? 'AJUSTAR ASSINATURA' : 'NOVA ASSINATURA'}
        title={isEditing ? 'Editar assinatura' : 'Nova assinatura'}
        description={
          isEditing
            ? 'Atualize o valor, a descrição e a categoria da assinatura.'
            : 'Configure frequência, valor, conta e data inicial.'
        }
        maxWidth={640}
        footer={
          <DesktopFormActions
            onCancel={onClose}
            onSave={() => void handleSave()}
            saveLabel={saveLabel}
            saving={saving}
            cancelDisabled={saving}
            hint="Alterações na assinatura valem para as próximas cobranças."
          />
        }
      >
        {desktopFields}

        {formError ? (
          <InlineFeedback
            message={formError}
            variant="error"
            style={styles.feedback}
          />
        ) : null}
      </DesktopFormModal>
    );
  }

  return (
    <FormModal
      visible
      title={isEditing ? 'Editar fixo' : 'Novo fixo'}
      error={formError ?? undefined}
      saving={saving}
      submitLabel={isEditing ? 'Salvar alterações' : 'Criar fixo'}
      submitIcon={isEditing ? icon('checkmark', 'check') : ICONS.add}
      onSubmit={() => void handleSave()}
      onClose={onClose}
    >
      {fields}
    </FormModal>
  );
}

const styles = StyleSheet.create({
  feedback: { marginTop: 18 },
  desktopFrequencyChip: { paddingHorizontal: 11 },
});

const mobileStyles = StyleSheet.create({
  field: { marginBottom: space.lg },
  numeric: { fontVariant: ['tabular-nums'] },
});
