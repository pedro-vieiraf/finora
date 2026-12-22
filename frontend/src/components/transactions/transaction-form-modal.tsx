import { useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { CurrencyInput } from '@/components/currency-input';
import DatePickerField from '@/components/date-picker-field';
import DateTimePickerFields from '@/components/date-time-picker-fields';
import {
  desktopColors,
  desktopFont,
} from '@/components/desktop/desktop-theme';
import {
  DesktopFormActions,
  DesktopFormField,
  DesktopFormModal,
  DesktopFormSelect,
  desktopFormStyles,
} from '@/components/desktop/forms/desktop-form';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { FREQUENCY_OPTIONS } from '@/components/recurrences/recurrence-utils';
import { MarkBillPayment } from '@/components/transactions/mark-bill-payment';
import { ReconcileTransfer } from '@/components/transactions/reconcile-transfer';
import { TrackSubscriptionButton } from '@/components/recurrences/track-subscription-button';
import { usePrivacy } from '@/contexts/privacy-context';
import { maskMoney } from '@/utils/privacy';
import { useFeedback } from '@/contexts/feedback-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useTransactions } from '@/contexts/transactions-context';
import { isBillPaymentCategory } from '@/utils/card-spending';
import type { Account } from '@/services/accounts-api';
import type { Category } from '@/services/categories-api';
import type { RecurrenceFrequency } from '@/services/recurrences-api';
import type {
  Transaction as ApiTransaction,
  TransactionType as ApiTransactionType,
} from '@/services/transactions-api';
import {
  formatDateParts,
  formatIsoDate,
  getLocalDateTimeParts,
  isSameLocalMinute,
  parseLocalDate,
  parseLocalDateTime,
  toIsoDate,
} from '@/utils/date-time';
import type { LegacyColors } from '@/constants/design-tokens';
import { space } from '@/constants/design-tokens';
import { useAppTheme, useLegacyThemedStyles } from '@/contexts/theme-context';
import { AppText } from '@/components/ui/app-text';
import { icon, money } from '@/components/ui/finance';
import { FormHint, FormInput, FormLabel, FormModal, FormNote, OptionList, useInputStyle } from '@/components/ui/form-modal';
import { FilterChips } from '@/components/ui/search-field';

export type TransactionFormMode = 'create' | 'edit';

type TransactionFormType = 'income' | 'expense' | 'transfer';

type TransactionForm = {
  type: TransactionFormType;
  amount: number;
  description: string;
  accountId: string;
  destinationAccountId: string;
  categoryId: string;
  date: string;
  time: string;
};

type TransactionFormModalProps = {
  mode: TransactionFormMode;
  transactionId?: string | null;
  accounts: Account[];
  categories: Category[];
  variant?: 'mobile' | 'desktop';
  onClose: () => void;
};

const makeCOLORS = (c: LegacyColors) => ({
  background: c.background,
  surface: c.surface,
  primary: c.primary,
  primaryLight: c.primarySoft,
  text: c.text,
  secondary: c.textSecondary,
  border: c.border,
  expense: c.expense,
});

const INITIAL_FORM: TransactionForm = {
  type: 'expense',
  amount: 0,
  description: '',
  accountId: '',
  destinationAccountId: '',
  categoryId: '',
  date: '',
  time: '',
};

const TRANSACTION_TYPES: {
  label: string;
  value: TransactionFormType;
}[] = [
  { label: 'Despesa', value: 'expense' },
  { label: 'Receita', value: 'income' },
  { label: 'Transferência', value: 'transfer' },
];

const CHECK_ICON = {
  ios: 'checkmark',
  android: 'check',
  web: 'check',
} satisfies SymbolViewProps['name'];

type FormFieldProps = {
  label: string;
  hint?: string;
  full?: boolean;
  isDesktop: boolean;
  children: ReactNode;
};

/**
 * Rótulo + controle no mesmo componente para manter o mobile inalterado e
 * aplicar a célula do grid apenas no desktop.
 */
function FormField({
  label,
  hint,
  full = false,
  isDesktop,
  children,
}: FormFieldProps) {
  const { styles } = useLegacyThemedStyles(makeStyles);
  if (isDesktop) {
    return (
      <DesktopFormField label={label} hint={hint} full={full} grid>
        {children}
      </DesktopFormField>
    );
  }

  return (
    <>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </>
  );
}

function Notice({
  isDesktop,
  children,
}: {
  isDesktop: boolean;
  children: ReactNode;
}) {
  const { styles } = useLegacyThemedStyles(makeStyles);
  return (
    <View
      style={[
        styles.readOnlyNotice,
        isDesktop && desktopFormStyles.notice,
      ]}
    >
      <Text
        style={[
          styles.readOnlyNoticeText,
          isDesktop && desktopFormStyles.noticeText,
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

function SelectionCheck({
  selected,
  isDesktop,
}: {
  selected: boolean;
  isDesktop: boolean;
}) {
  const { styles } = useLegacyThemedStyles(makeStyles);
  if (isDesktop) {
    return selected ? (
      <SymbolView
        name={CHECK_ICON}
        size={14}
        tintColor={desktopColors.primary}
        style={desktopFormStyles.selectionCheck}
      />
    ) : null;
  }

  return (
    <Text
      style={[
        styles.selectionCheck,
        selected && styles.selectionCheckSelected,
      ]}
    >
      {selected ? '✓' : ''}
    </Text>
  );
}

function mapTransactionType(type: ApiTransactionType): TransactionFormType {
  switch (type) {
    case 'INCOME':
      return 'income';
    case 'EXPENSE':
      return 'expense';
    case 'TRANSFER':
      return 'transfer';
  }
}

function toApiTransactionType(
  type: TransactionFormType,
): ApiTransactionType {
  switch (type) {
    case 'income':
      return 'INCOME';
    case 'expense':
      return 'EXPENSE';
    case 'transfer':
      return 'TRANSFER';
  }
}

function getDefaultDescription(type: TransactionFormType) {
  if (type === 'income') return 'Receita';
  if (type === 'transfer') return 'Transferência';
  return 'Despesa';
}

function buildInitialForm(
  mode: TransactionFormMode,
  transactionId: string | null | undefined,
  accounts: Account[],
  transactions: ApiTransaction[],
): TransactionForm {
  if (mode === 'edit') {
    const transaction = transactionId
      ? transactions.find((item) => item.id === transactionId)
      : undefined;

    if (!transaction) {
      return INITIAL_FORM;
    }

    return {
      type: mapTransactionType(transaction.type),
      amount: transaction.amount,
      description: (transaction.source === 'OPEN_FINANCE'
        ? transaction.customDescription
        : transaction.description) ?? '',
      accountId: transaction.accountId,
      destinationAccountId: transaction.destinationAccountId ?? '',
      categoryId: transaction.categoryId ?? '',
      ...getLocalDateTimeParts(transaction.timestamp),
    };
  }

  const active = accounts.filter((account) => account.status === 'ACTIVE');

  return {
    ...INITIAL_FORM,
    accountId: active[0]?.id ?? '',
    destinationAccountId:
      active.find((account) => account.id !== active[0]?.id)?.id ?? '',
    date: formatDateParts(new Date()),
  };
}

/**
 * Formulário compartilhado de criação/edição/exclusão de transações.
 *
 * A lógica financeira permanece nos contexts; este componente apenas
 * orquestra o preenchimento, validação e envio dos mesmos fluxos usados
 * pela tela mobile.
 */
export function TransactionFormModal({
  mode,
  transactionId = null,
  accounts,
  categories,
  variant = 'mobile',
  onClose,
}: TransactionFormModalProps) {
  const { styles, desktopColors: themeColors } = useLegacyThemedStyles(makeStyles);
  const COLORS = makeCOLORS(themeColors);
  const { colors: palette } = useAppTheme();
  const inputStyle = useInputStyle();
  const isDesktop = variant === 'desktop';

  const { showToast } = useFeedback();
  const { hidden } = usePrivacy();
  const { createRecurrence } = useRecurrences();
  const {
    transactions: apiTransactions,
    createTransaction,
    updateTransaction,
    updateImportedTransactionDetails,
    deleteTransaction,
  } = useTransactions();

  const [form, setForm] = useState<TransactionForm>(() =>
    buildInitialForm(mode, transactionId, accounts, apiTransactions),
  );
  const [formError, setFormError] = useState<string | null>(() =>
    mode === 'edit' &&
    (!transactionId ||
      !apiTransactions.some((item) => item.id === transactionId))
      ? 'Não foi possível encontrar essa transação nos dados atuais. Atualize a tela e tente novamente.'
      : null,
  );
  const [saving, setSaving] = useState(false);
  const [repeatTransaction, setRepeatTransaction] = useState(false);
  const [repeatFrequency, setRepeatFrequency] =
    useState<RecurrenceFrequency>('MONTHLY');
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState(false);
  const [openSelector, setOpenSelector] = useState<
    'account' | 'destination' | 'category' | null
  >(null);
  const savingRef = useRef(false);

  const editingTransactionId = mode === 'edit' ? transactionId : null;

  const editingTransaction = editingTransactionId
    ? apiTransactions.find((item) => item.id === editingTransactionId)
    : undefined;

  const isImported = editingTransaction?.source === 'OPEN_FINANCE';
  const readOnly = editingTransaction?.pending === true;
  const canCategorize = !readOnly && isImported && editingTransaction.type !== 'TRANSFER';
  // O backend não reajusta as duas contas de uma transferência editada.
  const amountLocked = mode === 'edit' && editingTransaction?.type === 'TRANSFER';
  const lockedFieldsNotice = amountLocked
    ? 'Tipo, contas e valor de uma transferência não mudam. Para mudar, exclua a transação e crie outra.'
    : 'Tipo e contas não mudam. Para mudar, exclua a transação e crie outra.';
  const canMarkBillPayment = editingTransaction?.type === 'EXPENSE' && !categories.some((category) =>
    category.id === editingTransaction.categoryId && isBillPaymentCategory(category));

  const deletingDescription = editingTransaction
    ? editingTransaction.description?.trim() ||
      getDefaultDescription(mapTransactionType(editingTransaction.type))
    : '';

  const activeAccounts = accounts.filter(
    (account) => account.status === 'ACTIVE',
  );

  const accountOptions = activeAccounts.map((account) => ({
    value: account.id,
    label: account.name,
  }));

  const destinationOptions = activeAccounts
    .filter((account) => account.id !== form.accountId)
    .map((account) => ({ value: account.id, label: account.name }));

  const categoryOptions = [
    ...(mode === 'create' ? [{ value: '', label: 'Sem categoria' }] : []),
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  const sourceAccount = accounts.find(
    (account) => account.id === form.accountId,
  );

  const destinationAccount = accounts.find(
    (account) => account.id === form.destinationAccountId,
  );

  const selectAccount = (accountId: string) => {
    setOpenSelector(null);
    setForm((current) => ({
      ...current,
      accountId,
      destinationAccountId:
        current.destinationAccountId === accountId
          ? activeAccounts.find((account) => account.id !== accountId)?.id ??
            ''
          : current.destinationAccountId,
    }));
  };

  const updateForm = <K extends keyof TransactionForm>(
    key: K,
    value: TransactionForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const closeModal = () => {
    if (saving || deletingTransaction) return;

    if (deleteConfirmVisible) {
      setDeleteConfirmVisible(false);
      setDeleteError(null);
      return;
    }

    setFormError(null);
    setDeleteConfirmVisible(false);
    setDeleteError(null);
    onClose();
  };

  const handleSave = async () => {
    if (savingRef.current) {
      return;
    }

    setFormError(null);

    const amount = form.amount;

    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Informe um valor maior que zero.');
      return;
    }

    // A data só pode ser editada em transações manuais; as importadas do
    // Open Finance mantêm o horário original. Só enviamos o timestamp quando
    // a data/hora realmente muda, para não zerar os segundos à toa.
    let editedTimestamp: string | undefined;

    if (mode === 'edit' && editingTransaction?.source === 'MANUAL') {
      const parsedDateTime = parseLocalDateTime(form.date, form.time);

      if (!parsedDateTime) {
        setFormError(
          'Informe uma data válida (DD/MM/AAAA) e um horário válido (HH:mm).',
        );
        return;
      }

      const originalDateTime = new Date(editingTransaction.timestamp);

      if (
        Number.isNaN(originalDateTime.getTime()) ||
        !isSameLocalMinute(originalDateTime, parsedDateTime)
      ) {
        editedTimestamp = parsedDateTime.toISOString();
      }
    }

    if (mode === 'create') {
      const sourceAccount = activeAccounts.find(
        (account) => account.id === form.accountId,
      );

      if (!sourceAccount) {
        setFormError('Selecione uma conta de origem ativa.');
        return;
      }

      if (
        form.type === 'transfer' &&
        (!form.destinationAccountId ||
          form.destinationAccountId === form.accountId ||
          !activeAccounts.some(
            (account) => account.id === form.destinationAccountId,
          ))
      ) {
        setFormError(
          'Selecione uma conta de destino ativa, diferente da origem.',
        );
        return;
      }
    }

    let recurrenceStartDate: string | undefined;

    if (mode === 'create' && repeatTransaction) {
      if (form.type === 'transfer') {
        setFormError(
          'Transferências não podem ser configuradas como recorrentes.',
        );
        return;
      }

      const parsedDate = parseLocalDate(form.date);

      if (!parsedDate) {
        setFormError('Informe uma data inicial válida (DD/MM/AAAA).');
        return;
      }

      recurrenceStartDate = toIsoDate(parsedDate);
    }

    setSaving(true);
    savingRef.current = true;

    try {
      if (mode === 'create') {
        if (repeatTransaction && recurrenceStartDate) {
          await createRecurrence({
            amount,
            currency: 'BRL',
            type: form.type === 'income' ? 'INCOME' : 'EXPENSE',
            description: form.description.trim() || null,
            accountId: form.accountId,
            categoryId: form.categoryId || null,
            frequency: repeatFrequency,
            startDate: recurrenceStartDate,
          });
        } else {
          await createTransaction({
            amount,
            currency: 'BRL',
            type: toApiTransactionType(form.type),
            description: form.description.trim() || null,
            accountId: form.accountId,
            ...(form.type === 'transfer'
              ? { destinationAccountId: form.destinationAccountId }
              : {}),
            ...(form.type !== 'transfer' && form.categoryId
              ? { categoryId: form.categoryId }
              : {}),
          });
        }
      } else {
        if (!editingTransactionId) {
          throw new Error('Não foi possível identificar a transação.');
        }

        const originalTransaction = apiTransactions.find(
          (transaction) => transaction.id === editingTransactionId,
        );

        if (!originalTransaction) {
          throw new Error(
            'A transação não está mais disponível. Atualize a lista e tente novamente.',
          );
        }

        await updateTransaction(editingTransactionId, {
          amount,
          // Texto vazio limpa a descrição; null significaria "não alterar".
          description: form.description.trim(),
          ...(originalTransaction.type !== 'TRANSFER' && form.categoryId
            ? { categoryId: form.categoryId }
            : {}),
          ...(editedTimestamp ? { timestamp: editedTimestamp } : {}),
        });
      }

      onClose();
      setFormError(null);
      setDeleteConfirmVisible(false);
      setDeleteError(null);

      showToast({
        variant: 'success',
        title:
          mode === 'create' && repeatTransaction
            ? 'Fixo criado'
            : mode === 'create'
              ? 'Transação criada'
              : 'Transação atualizada',
        message:
          mode === 'create' && repeatTransaction
            ? recurrenceStartDate &&
              recurrenceStartDate <= toIsoDate(new Date())
              ? 'O primeiro lançamento aparecerá em instantes.'
              : `A primeira ocorrência será gerada em ${formatIsoDate(
                  recurrenceStartDate ?? '',
                )}.`
            : 'O saldo da conta foi atualizado.',
      });
    } catch (cause) {
      setFormError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar a transação.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveImportedDetails = async () => {
    if (!editingTransactionId || !isImported || readOnly || savingRef.current) return;

    savingRef.current = true;
    setSaving(true);
    setFormError(null);
    try {
      await updateImportedTransactionDetails(
        editingTransactionId,
        canCategorize ? form.categoryId || null : null,
        form.description.trim() || null,
      );
      onClose();
      showToast({ variant: 'success', title: 'Detalhes atualizados' });
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar os detalhes.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingTransactionId) {
      setFormError(
        'Atualize a lista antes de tentar excluir essa transação.',
      );
      return;
    }

    setDeleteError(null);
    setDeleteConfirmVisible(true);
  };

  const cancelDelete = () => {
    if (deletingTransaction) {
      return;
    }

    setDeleteConfirmVisible(false);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!editingTransactionId || deletingTransaction) {
      return;
    }

    setDeletingTransaction(true);
    setDeleteError(null);

    try {
      await deleteTransaction(editingTransactionId);

      setDeleteConfirmVisible(false);
      setFormError(null);
      setDeleteError(null);
      onClose();

      showToast({
        variant: 'success',
        title: 'Transação excluída',
        message: 'O histórico foi atualizado.',
      });
    } catch (cause) {
      setDeleteError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível excluir a transação. Tente novamente.',
      );
    } finally {
      setDeletingTransaction(false);
    }
  };

  const categoryField = (
        <FormField
          label="Categoria"
          hint={
            mode === 'edit' && !form.categoryId
              ? 'A transação continuará sem categoria se você não selecionar uma.'
              : undefined
          }
          isDesktop={isDesktop}
        >
          <View
            style={
              isDesktop
                ? desktopFormStyles.selectionList
                : styles.selectionList
            }
          >
            {(mode === 'create' || canCategorize) && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: form.categoryId === '',
                }}
                onPress={() => updateForm('categoryId', '')}
                style={({ pressed }) =>
                  isDesktop
                    ? [
                        desktopFormStyles.selectionOption,
                        form.categoryId === '' &&
                          desktopFormStyles.selectionOptionSelected,
                        pressed &&
                          form.categoryId !== '' &&
                          desktopFormStyles.selectionOptionPressed,
                      ]
                    : [
                        styles.selectionOption,
                        form.categoryId === '' &&
                          styles.selectionOptionSelected,
                      ]
                }
              >
                <Text
                  style={
                    isDesktop
                      ? [
                          desktopFormStyles.selectionOptionText,
                          form.categoryId === '' &&
                            desktopFormStyles.selectionOptionTextSelected,
                        ]
                      : [
                          styles.selectionOptionText,
                          form.categoryId === '' &&
                            styles.selectionOptionTextSelected,
                        ]
                  }
                >
                  Sem categoria
                </Text>
                <SelectionCheck
                  selected={form.categoryId === ''}
                  isDesktop={isDesktop}
                />
              </Pressable>
            )}

            {categories.map((category) => {
              const selected = form.categoryId === category.id;

              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => updateForm('categoryId', category.id)}
                  style={({ pressed }) =>
                    isDesktop
                      ? [
                          desktopFormStyles.selectionOption,
                          selected &&
                            desktopFormStyles.selectionOptionSelected,
                          pressed &&
                            !selected &&
                            desktopFormStyles.selectionOptionPressed,
                        ]
                      : [
                          styles.selectionOption,
                          selected && styles.selectionOptionSelected,
                        ]
                  }
                >
                  <Text
                    style={
                      isDesktop
                        ? [
                            desktopFormStyles.selectionOptionText,
                            selected &&
                              desktopFormStyles.selectionOptionTextSelected,
                          ]
                        : [
                            styles.selectionOptionText,
                            selected && styles.selectionOptionTextSelected,
                          ]
                    }
                  >
                    {category.name}
                  </Text>
                  <SelectionCheck
                    selected={selected}
                    isDesktop={isDesktop}
                  />
                </Pressable>
              );
            })}

            {categories.length === 0 && (
              <Text
                style={
                  isDesktop
                    ? desktopFormStyles.noOptionsText
                    : styles.noOptionsText
                }
              >
                Nenhuma categoria cadastrada. Você pode salvar sem categoria e
                cadastrar uma depois.
              </Text>
            )}
          </View>
        </FormField>
  );

  const mobileCategoryField = (
    <>
      <FormLabel>Categoria</FormLabel>
      {categories.length === 0 ? (
        <FormHint>Nenhuma categoria cadastrada. Dá para salvar sem e cadastrar uma depois.</FormHint>
      ) : (
        <FilterChips
          options={[
            ...(mode === 'create' || canCategorize ? [{ value: '', label: 'Sem categoria' }] : []),
            ...categories.map((category) => ({ value: category.id, label: category.name })),
          ]}
          value={form.categoryId}
          onChange={(categoryId) => updateForm('categoryId', categoryId)}
          style={mobileStyles.field}
        />
      )}
      {mode === 'edit' && !form.categoryId ? (
        <FormHint>Sem escolher, a transação continua sem categoria.</FormHint>
      ) : null}
    </>
  );

  const accountOption = (account: Account) => ({
    value: account.id,
    label: account.name,
    detail: `Saldo ${maskMoney(money(account.balance), hidden)}`,
  });

  const fields = (
    <>
      {mode === 'create' ? (
        <>
          <FilterChips
            options={TRANSACTION_TYPES}
            value={form.type}
            onChange={(type) => {
              updateForm('type', type);
              if (type === 'transfer') {
                updateForm('categoryId', '');
                setRepeatTransaction(false);
              }
            }}
            style={mobileStyles.field}
          />
          {form.type === 'transfer' ? <FormHint>Transferências não podem ser recorrentes.</FormHint> : null}
        </>
      ) : (
        <FormNote>{lockedFieldsNotice}</FormNote>
      )}

      <FormLabel>Valor</FormLabel>
      <CurrencyInput
        value={form.amount}
        onChangeValue={(value) => updateForm('amount', value)}
        style={[inputStyle, mobileStyles.numeric, amountLocked && { backgroundColor: palette.surfaceMuted, color: palette.textSecondary }]}
        editable={!amountLocked}
        accessibilityLabel="Valor da transação em reais"
      />

      <FormLabel>Descrição</FormLabel>
      <FormInput
        value={form.description}
        onChangeText={(value) => updateForm('description', value)}
        placeholder="Ex.: Mercado, salário, aluguel"
        maxLength={160}
        accessibilityLabel="Descrição da transação"
      />

      {mode === 'edit' &&
        (editingTransaction?.source === 'MANUAL' ? (
          <>
            <FormLabel>Data e hora</FormLabel>
            <View style={mobileStyles.field}>
              <DateTimePickerFields
                date={form.date}
                time={form.time}
                onDateChange={(value) => updateForm('date', value)}
                onTimeChange={(value) => updateForm('time', value)}
              />
            </View>
            <FormHint>Mudar a data e a hora não muda o valor, só quando ela aconteceu.</FormHint>
          </>
        ) : (
          <FormNote>A data veio do Open Finance e não pode mudar.</FormNote>
        ))}

      {mode === 'create' ? (
        <>
          <FormLabel>{form.type === 'transfer' ? 'Sai da conta' : 'Conta'}</FormLabel>
          {activeAccounts.length === 0 ? (
            <FormHint warning>Nenhuma conta ativa disponível.</FormHint>
          ) : (
            <OptionList options={activeAccounts.map(accountOption)} value={form.accountId} onChange={selectAccount} />
          )}
        </>
      ) : null}

      {mode === 'create' && form.type === 'transfer' ? (
        <>
          <FormLabel>Entra na conta</FormLabel>
          {destinationOptions.length === 0 ? (
            <FormHint warning>Você precisa de pelo menos duas contas ativas para transferir.</FormHint>
          ) : (
            <OptionList
              options={activeAccounts.filter((account) => account.id !== form.accountId).map(accountOption)}
              value={form.destinationAccountId}
              onChange={(id) => updateForm('destinationAccountId', id)}
            />
          )}
        </>
      ) : null}

      {form.type !== 'transfer' && mobileCategoryField}

      {mode === 'create' && form.type !== 'transfer' ? (
        <>
          <View style={mobileStyles.repeat}>
            <View style={mobileStyles.repeatText}>
              <AppText variant="bodyStrong">Repetir</AppText>
              <AppText variant="label" tone="secondary">Cria um fixo em vez de um lançamento avulso.</AppText>
            </View>
            <Switch
              accessibilityLabel="Repetir transação"
              value={repeatTransaction}
              onValueChange={setRepeatTransaction}
              trackColor={{ true: palette.primary, false: palette.border }}
            />
          </View>
          {repeatTransaction ? (
            <>
              <FormLabel>Repete</FormLabel>
              <FilterChips
                options={FREQUENCY_OPTIONS}
                value={repeatFrequency}
                onChange={setRepeatFrequency}
                style={mobileStyles.field}
              />
              <FormLabel>Começa em</FormLabel>
              <View style={mobileStyles.field}>
                <DatePickerField
                  value={form.date}
                  onChange={(value) => updateForm('date', value)}
                  accessibilityLabel="Data inicial da recorrência"
                />
              </View>
              <FormHint>O primeiro lançamento segue a data inicial. Os próximos seguem a frequência.</FormHint>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );

  const mobileImportedFields = readOnly && editingTransaction ? (
    <>
      <FormLabel>Descrição do banco</FormLabel>
      <AppText style={mobileStyles.readOnlyLine}>{editingTransaction.description || 'Despesa'}</AppText>
      <AppText variant="amount" numeric style={mobileStyles.field}>
        {maskMoney(money(editingTransaction.amount, editingTransaction.currency), hidden)}
      </AppText>
    </>
  ) : (
    <>
      <FormLabel>Descrição personalizada</FormLabel>
      <FormInput
        value={form.description}
        onChangeText={(value) => updateForm('description', value)}
        placeholder="Ex.: Mercado, salário, aluguel"
        maxLength={160}
        editable={!saving}
        accessibilityLabel="Descrição personalizada"
      />
      {editingTransaction?.description ? (
        <FormHint>Descrição do banco: {editingTransaction.description}</FormHint>
      ) : null}
      {canCategorize ? mobileCategoryField : <FormNote>Transferências internas não têm categoria.</FormNote>}
      {editingTransaction?.type === 'EXPENSE' ? (
        <ReconcileTransfer debit={editingTransaction} accounts={accounts} onDone={onClose} />
      ) : null}
      {canMarkBillPayment ? <MarkBillPayment debit={editingTransaction} onDone={onClose} /> : null}
      {editingTransaction?.type === 'EXPENSE' && editingTransaction.description?.trim() ? (
        <View style={[mobileStyles.subscription, { borderColor: palette.border }]}>
          <AppText variant="bodyStrong">{editingTransaction.description}</AppText>
          <TrackSubscriptionButton
            charge={{ source: 'BANK', transactionId: editingTransaction.id }}
            description={editingTransaction.description}
          />
        </View>
      ) : null}
    </>
  );

  const desktopFields = (
    <>
      <DesktopFormField
        label="Tipo de transação"
        hint={
          mode === 'edit'
            ? lockedFieldsNotice
            : form.type === 'transfer'
              ? 'Transferências não podem ser configuradas como recorrentes.'
              : undefined
        }
      >
        <View style={desktopFormStyles.optionRow}>
          {TRANSACTION_TYPES.map((item) => {
            const selected = form.type === item.value;
            const typeDisabled = mode === 'edit';

            return (
              <Pressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: typeDisabled }}
                disabled={typeDisabled}
                onPress={() => {
                  updateForm('type', item.value);
                  setOpenSelector(null);

                  if (item.value === 'transfer') {
                    updateForm('categoryId', '');
                    setRepeatTransaction(false);
                  }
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
                  {item.label}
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
            style={[desktopFormStyles.input, amountLocked && desktopFormStyles.disabled]}
            accessibilityLabel="Valor da transação em reais"
            editable={!saving && !amountLocked}
          />
        </DesktopFormField>

        <DesktopFormField label="Descrição" style={desktopFormStyles.fieldHalf}>
          <TextInput
            value={form.description}
            onChangeText={(value) => updateForm('description', value)}
            onFocus={() => setOpenSelector(null)}
            placeholder="Ex.: Mercado, salário, aluguel..."
            placeholderTextColor={desktopColors.textMuted}
            style={desktopFormStyles.input}
            maxLength={160}
            accessibilityLabel="Descrição da transação"
            editable={!saving}
          />
        </DesktopFormField>
      </View>

      <View style={desktopFormStyles.gridRow}>
        <DesktopFormField
          label={form.type === 'transfer' ? 'Conta de origem' : 'Conta'}
          style={desktopFormStyles.fieldHalf}
        >
          {mode === 'create' ? (
            activeAccounts.length === 0 ? (
              <Text style={desktopFormStyles.noOptionsText}>
                Nenhuma conta ativa disponível.
              </Text>
            ) : (
              <DesktopFormSelect
                value={form.accountId}
                options={accountOptions}
                onChange={selectAccount}
                accessibilityLabel="Selecionar conta da transação"
                placeholder="Selecione a conta"
                searchPlaceholder="Pesquisar conta..."
                emptyLabel="Nenhuma conta encontrada."
                disabled={saving}
                open={openSelector === 'account'}
                onOpenChange={(open) =>
                  setOpenSelector(open ? 'account' : null)
                }
              />
            )
          ) : (
            <View style={desktopFormStyles.readonlyField}>
              <Text
                numberOfLines={1}
                style={desktopFormStyles.readonlyValue}
              >
                {sourceAccount?.name ?? 'Conta não encontrada'}
              </Text>
            </View>
          )}
        </DesktopFormField>

        {form.type === 'transfer' ? (
          <DesktopFormField
            label="Conta de destino"
            hint={
              destinationOptions.length === 0
                ? 'Você precisa de pelo menos duas contas ativas para realizar uma transferência.'
                : undefined
            }
            style={desktopFormStyles.fieldHalf}
          >
            {mode === 'create' ? (
              <DesktopFormSelect
                value={form.destinationAccountId}
                options={destinationOptions}
                onChange={(value) => {
                  setOpenSelector(null);
                  updateForm('destinationAccountId', value);
                }}
                accessibilityLabel="Selecionar conta de destino"
                placeholder={
                  destinationOptions.length === 0
                    ? 'Nenhuma conta disponível'
                    : 'Selecione a conta'
                }
                searchPlaceholder="Pesquisar conta..."
                emptyLabel="Nenhuma conta de destino disponível."
                disabled={saving || destinationOptions.length === 0}
                open={openSelector === 'destination'}
                onOpenChange={(open) =>
                  setOpenSelector(open ? 'destination' : null)
                }
              />
            ) : (
              <View style={desktopFormStyles.readonlyField}>
                <Text
                  numberOfLines={1}
                  style={desktopFormStyles.readonlyValue}
                >
                  {destinationAccount?.name ?? 'Conta não encontrada'}
                </Text>
              </View>
            )}
          </DesktopFormField>
        ) : (
          <DesktopFormField
            label="Categoria"
            hint={
              mode === 'edit' && !form.categoryId
                ? 'A transação continuará sem categoria se você não selecionar uma.'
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
              accessibilityLabel="Selecionar categoria da transação"
              placeholder="Sem categoria"
              searchPlaceholder="Pesquisar categoria..."
              emptyLabel={
                categories.length === 0
                  ? 'Nenhuma categoria cadastrada.'
                  : 'Nenhuma categoria encontrada.'
              }
              disabled={saving}
              open={openSelector === 'category'}
              onOpenChange={(open) =>
                setOpenSelector(open ? 'category' : null)
              }
            />
          </DesktopFormField>
        )}
      </View>

      {mode === 'edit' &&
        (editingTransaction?.source === 'MANUAL' ? (
          <DesktopFormField
            label="Data e horário"
            hint="Alterar a data e o horário não muda o valor da transação, apenas quando ela aconteceu."
          >
            <DateTimePickerFields
              date={form.date}
              time={form.time}
              onDateChange={(value) => updateForm('date', value)}
              onTimeChange={(value) => updateForm('time', value)}
              variant="desktop"
            />
          </DesktopFormField>
        ) : (
          <Notice isDesktop>
            A data desta transação foi definida pelo Open Finance e não pode ser
            alterada.
          </Notice>
        ))}

      {mode === 'create' && form.type !== 'transfer' ? (
        <View style={styles.repeatCard}>
          <View style={styles.repeatHeader}>
            <View style={styles.repeatHeaderText}>
              <Text style={[styles.repeatTitle, styles.desktopText]}>
                Repetir transação
              </Text>
              <Text style={[styles.repeatDescription, styles.desktopText]}>
                Crie uma regra automática em vez de uma transação avulsa.
              </Text>
            </View>

            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Repetir transação"
              accessibilityState={{ checked: repeatTransaction }}
              onPress={() => setRepeatTransaction((current) => !current)}
              style={[
                styles.switchTrack,
                repeatTransaction && styles.switchTrackOn,
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  repeatTransaction && styles.switchThumbOn,
                ]}
              />
            </Pressable>
          </View>

          {repeatTransaction ? (
            <>
              <Text style={styles.desktopInlineLabel}>Frequência</Text>
              <View style={desktopFormStyles.chipRow}>
                {FREQUENCY_OPTIONS.map((option) => {
                  const selected = repeatFrequency === option.value;

                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setRepeatFrequency(option.value)}
                      style={({ pressed }) => [
                        desktopFormStyles.chip,
                        selected && desktopFormStyles.chipSelected,
                        pressed &&
                          !selected &&
                          desktopFormStyles.chipPressed,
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

              <Text style={styles.desktopInlineLabel}>Data inicial</Text>
              <DatePickerField
                value={form.date}
                onChange={(value) => updateForm('date', value)}
                accessibilityLabel="Data inicial da recorrência"
                variant="desktop"
              />

              <Text
                style={[
                  desktopFormStyles.fieldHint,
                  styles.desktopRepeatHint,
                ]}
              >
                O primeiro lançamento segue a data inicial. Os próximos seguem a frequência escolhida.
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
    </>
  );

  const importedFields = readOnly && editingTransaction ? (
    <FormField label="Descrição do banco" isDesktop={isDesktop}>
      <Text style={isDesktop ? desktopFormStyles.fieldHint : styles.fieldHint}>
        {editingTransaction.description || 'Despesa'}
      </Text>
      <Text style={isDesktop ? desktopFormStyles.fieldHint : styles.fieldHint}>
        {maskMoney(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: editingTransaction.currency })
          .format(editingTransaction.amount), hidden)}
      </Text>
    </FormField>
  ) : (
    <>
      <FormField label="Descrição personalizada" isDesktop={isDesktop}>
        <TextInput
          value={form.description}
          onChangeText={(value) => updateForm('description', value)}
          placeholder="Ex.: Mercado, salário, aluguel..."
          placeholderTextColor={isDesktop ? desktopColors.textMuted : COLORS.secondary}
          style={isDesktop ? desktopFormStyles.input : styles.formInput}
          maxLength={160}
          editable={!saving}
          accessibilityLabel="Descrição personalizada"
        />
        {editingTransaction?.description ? (
          <Text style={isDesktop ? desktopFormStyles.fieldHint : styles.fieldHint}>
            Descrição do banco: {editingTransaction.description}
          </Text>
        ) : null}
      </FormField>
      {canCategorize ? categoryField : (
        <Notice isDesktop={isDesktop}>Transferências internas não têm categoria.</Notice>
      )}
      {editingTransaction?.type === 'EXPENSE' ? (
        <ReconcileTransfer debit={editingTransaction} accounts={accounts} onDone={onClose} />
      ) : null}
      {canMarkBillPayment ? <MarkBillPayment debit={editingTransaction} onDone={onClose} /> : null}
    </>
  );
  const title = mode === 'create'
    ? 'Nova transação'
    : readOnly ? 'Detalhes da transação' : isImported ? 'Editar detalhes' : 'Editar transação';
  const saveLabel = mode === 'create' ? 'Salvar transação' : 'Salvar alterações';
  const onSave = isImported ? saveImportedDetails : handleSave;

  const feedback = formError ? (
    <InlineFeedback
      message={formError}
      variant="error"
      style={styles.formFeedback}
    />
  ) : null;

  const deleteDialog = (
    <ConfirmDialog
      embedded
      visible={deleteConfirmVisible}
      title="Excluir transação?"
      message={
        `Deseja excluir "${deletingDescription}"? Essa operação ` +
        'também reverterá o efeito da transação no saldo da conta, ' +
        'quando aplicável.'
      }
      confirmLabel="Excluir"
      tone="danger"
      loading={deletingTransaction}
      error={deleteError}
      onConfirm={() => void confirmDelete()}
      onCancel={cancelDelete}
    />
  );

  if (isDesktop) {
    return (
      <DesktopFormModal
        onClose={closeModal}
        closeDisabled={saving || deletingTransaction}
        eyebrow={
          mode === 'create'
            ? 'NOVA MOVIMENTAÇÃO'
            : 'DETALHES DA MOVIMENTAÇÃO'
        }
        title={title}
        description={
          mode === 'create'
            ? 'Registre uma receita, despesa ou transferência entre contas.'
            : 'Ajuste os dados permitidos para esta movimentação.'
        }
        maxWidth={820}
        overlay={deleteDialog}
        footer={readOnly ? undefined : (
          <DesktopFormActions
            onCancel={closeModal}
            onSave={() => void onSave()}
            saveLabel={saveLabel}
            saving={saving}
            cancelDisabled={saving || deletingTransaction}
            destructiveAction={
              mode === 'edit' && editingTransactionId && !isImported
                ? {
                    label: 'Excluir transação',
                    onPress: handleDelete,
                    disabled: saving || deletingTransaction,
                  }
                : undefined
            }
          />
        )}
      >
        {isImported ? importedFields : desktopFields}
        {feedback}
      </DesktopFormModal>
    );
  }

  const canDelete = mode === 'edit' && editingTransactionId && !isImported;

  return (
    <FormModal
      visible
      title={title}
      error={formError ?? undefined}
      saving={saving || deletingTransaction}
      submitLabel={readOnly ? undefined : saveLabel}
      submitIcon={icon('checkmark', 'check')}
      cancelLabel={readOnly ? 'Fechar' : 'Cancelar'}
      overlay={deleteDialog}
      onSubmit={() => void onSave()}
      onClose={closeModal}
    >
      {isImported ? mobileImportedFields : fields}
      {canDelete ? (
        <Pressable
          accessibilityRole="button"
          onPress={handleDelete}
          disabled={saving || deletingTransaction}
          style={({ pressed }) => [mobileStyles.delete, pressed && { opacity: 0.6 }]}
        >
          <AppText variant="labelStrong" tone="expense">Excluir transação</AppText>
        </Pressable>
      ) : null}
    </FormModal>
  );
}

const makeStyles = (c: LegacyColors) => {
  const COLORS = makeCOLORS(c);
  return StyleSheet.create({
  fieldLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 9,
  },
  formInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 14,
  },
  readOnlyNotice: {
    backgroundColor: COLORS.primaryLight,
    padding: 13,
    borderRadius: 12,
  },
  readOnlyNoticeText: {
    color: COLORS.primary,
    fontSize: 12,
    lineHeight: 18,
  },
  selectionList: {
    gap: 7,
  },
  selectionOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  selectionOptionSelected: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  selectionOptionText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '500',
  },
  selectionOptionTextSelected: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  selectionCheck: {
    color: 'transparent',
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 10,
  },
  selectionCheckSelected: {
    color: COLORS.primary,
  },
  noOptionsText: {
    color: COLORS.secondary,
    fontSize: 12,
    lineHeight: 18,
    paddingVertical: 5,
  },
  repeatCard: {
    marginTop: 22,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  repeatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  repeatHeaderText: {
    flex: 1,
  },
  repeatTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  repeatDescription: {
    color: COLORS.secondary,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  switchTrack: {
    width: 46,
    height: 28,
    borderRadius: 14,
    padding: 3,
    backgroundColor: COLORS.border,
    justifyContent: 'center',
  },
  switchTrackOn: {
    backgroundColor: COLORS.primary,
  },
  switchThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  switchThumbOn: {
    alignSelf: 'flex-end',
  },
  fieldHint: {
    color: COLORS.secondary,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
  },
  formFeedback: {
    marginTop: 18,
  },
  desktopInlineLabel: {
    marginTop: 16,
    marginBottom: 7,
    color: desktopColors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    fontFamily: desktopFont,
  },
  desktopText: {
    fontFamily: desktopFont,
  },
  desktopRepeatHint: {
    marginTop: 10,
  },
  deleteButtonText: {
    color: COLORS.expense,
    fontSize: 13,
    fontWeight: '700',
  },
});
};

const mobileStyles = StyleSheet.create({
  field: { marginBottom: space.lg },
  numeric: { fontVariant: ['tabular-nums'] },
  readOnlyLine: { marginBottom: space.sm },
  delete: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: space.sm },
  repeat: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  repeatText: { flex: 1, minWidth: 0, gap: 2 },
  subscription: { marginBottom: space.lg, padding: space.md, gap: space.sm, borderWidth: 1, borderRadius: 10 },
});
