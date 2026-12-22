import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import {
  getAccounts,
  type Account,
} from '@/services/accounts-api';
import { AmbiguousRequestError, ApiError } from '@/services/api';
import {
  getTransaction,
  type CreateTransactionInput,
  type TransactionType,
} from '@/services/transactions-api';
import {
  getCategories,
  type Category,
} from '@/services/categories-api';
import { CurrencyInput } from '@/components/currency-input';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { useAccounts } from '@/contexts/accounts-context';
import { useFeedback } from '@/contexts/feedback-context';
import { useTransactions } from '@/contexts/transactions-context';
import { createUuid } from '@/utils/uuid';
import { layout, space, typography, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { AppText } from '@/components/ui/app-text';
import { ICONS, IconButton, PrimaryButton, SecondaryButton, icon, money, useMoney } from '@/components/ui/finance';
import { FormHint, FormInput, FormLabel, FormNote, OptionList, useInputStyle } from '@/components/ui/form-modal';
import { FilterChips } from '@/components/ui/search-field';

type FormType = TransactionType;

type FormFeedback = {
  variant: 'error' | 'warning';
  title: string;
  message: string;
};

export default function NewTransactionScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inputStyle = useInputStyle();
  const mask = useMoney();
  const router = useRouter();
  const { showToast } = useFeedback();
  const { createTransaction, refreshTransactions } = useTransactions();
  const { refreshAccounts } = useAccounts();

  // Impede envios duplicados antes mesmo de o estado React ser atualizado.
  const submitLock = useRef(false);

  // Mantém os ids das tentativas por payload para que um reenvio após erro
  // ambíguo seja idempotente, mesmo que o usuário edite e volte ao valor
  // original.
  const submissionsRef = useRef<Map<string, string>>(new Map());

  const [type, setType] = useState<FormType>('EXPENSE');
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formFeedback, setFormFeedback] = useState<FormFeedback | null>(null);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.status === 'ACTIVE'),
    [accounts],
  );

  const availableDestinations = useMemo(
    () => activeAccounts.filter((account) => account.id !== accountId),
    [activeAccounts, accountId],
  );

  const selectedAccount = activeAccounts.find(
    (account) => account.id === accountId,
  );

  const selectedDestination = availableDestinations.find(
    (account) => account.id === destinationAccountId,
  );

  const loadOptions = useCallback((signal?: AbortSignal) => {
    return Promise.all([getAccounts(), getCategories()]).then(
      ([loadedAccounts, loadedCategories]) => {
        if (signal?.aborted) return;

        setAccounts(loadedAccounts);
        setCategories(loadedCategories);

        setAccountId((current) =>
          loadedAccounts.some(
            (account) =>
              account.id === current && account.status === 'ACTIVE',
          )
            ? current
            : loadedAccounts.find((account) => account.status === 'ACTIVE')
                ?.id ?? '',
        );

        setDestinationAccountId((current) =>
          loadedAccounts.some(
            (account) =>
              account.id === current && account.status === 'ACTIVE',
          )
            ? current
            : '',
        );

        setCategoryId((current) =>
          loadedCategories.some((category) => category.id === current)
            ? current
            : '',
        );
      },
      (error: unknown) => {
        if (signal?.aborted) return;

        setLoadError(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar contas e categorias.',
        );
      },
    ).finally(() => {
      if (!signal?.aborted) setLoadingOptions(false);
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadOptions(controller.signal);
    return () => controller.abort();
  }, [loadOptions]);

  function retryLoadOptions() {
    setLoadingOptions(true);
    setLoadError(null);
    void loadOptions();
  }

  function changeType(nextType: FormType) {
    setFormFeedback(null);
    setType(nextType);

    if (nextType === 'TRANSFER') {
      setCategoryId('');
    } else {
      setDestinationAccountId('');
    }
  }

  function validateForm(): string | null {
    if (!Number.isFinite(amount) || amount <= 0) {
      return 'Informe um valor maior que zero.';
    }

    if (!accountId || !selectedAccount) {
      return 'Selecione uma conta de origem ativa.';
    }

    if (type === 'TRANSFER') {
      if (!destinationAccountId || !selectedDestination) {
        return 'Selecione uma conta de destino ativa.';
      }

      if (destinationAccountId === accountId) {
        return 'A conta de origem e a de destino devem ser diferentes.';
      }
    }

    return null;
  }

  async function wasTransactionCreated(
      id: string,
  ): Promise<boolean | null> {
    try {
      await getTransaction(id);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return false;
      }

      return null;
    }
  }

  async function refreshAfterRecovery() {
    await Promise.allSettled([
      refreshTransactions(),
      refreshAccounts(),
    ]);
  }

  async function handleSubmit() {
    // O ref bloqueia chamadas simultâneas sem depender do próximo render.
    if (submitLock.current || submitting || loadingOptions) {
      return;
    }

    setFormFeedback(null);

    if (loadError) {
      setFormFeedback({
        variant: 'warning',
        title: 'Dados indisponíveis',
        message: 'Tente carregar as contas e categorias novamente.',
      });
      return;
    }

    const validationError = validateForm();

    if (validationError) {
      setFormFeedback({
        variant: 'error',
        title: 'Confira os dados',
        message: validationError,
      });
      return;
    }

    const normalizedDescription = description.trim();

    const input: CreateTransactionInput =
      type === 'TRANSFER'
        ? {
            amount,
            currency: 'BRL',
            type,
            description: normalizedDescription || null,
            accountId,
            destinationAccountId,
          }
        : {
            amount,
            currency: 'BRL',
            type,
            description: normalizedDescription || null,
            accountId,
            categoryId: categoryId || null,
          };

    // O mesmo payload reutiliza o mesmo id. Assim, repetir o envio depois de
    // um timeout não cria uma segunda transação no backend.
    const payload = JSON.stringify(input);
    let submissionId = submissionsRef.current.get(payload);

    if (!submissionId) {
      submissionId = createUuid();
      submissionsRef.current.set(payload, submissionId);
    }

    // Definido sincronamente, antes da primeira operação assíncrona.
    submitLock.current = true;
    setSubmitting(true);

    try {
      await createTransaction({
        ...input,
        id: submissionId,
      });

      submissionsRef.current.delete(payload);

      showToast({
        variant: 'success',
        title: 'Transação salva',
        message: 'O saldo da conta foi atualizado.',
      });

      router.back();
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) {
        // O servidor recusou a requisição; não houve criação.
        submissionsRef.current.delete(payload);

        setFormFeedback({
          variant: 'error',
          title: 'Não foi possível salvar',
          message: error.message,
        });

        return;
      }

      if (error instanceof AmbiguousRequestError) {
        const created = await wasTransactionCreated(submissionId);

        if (created === true) {
          submissionsRef.current.delete(payload);
          await refreshAfterRecovery();

          showToast({
            variant: 'success',
            title: 'Transação salva',
            message: 'O saldo da conta foi atualizado.',
          });

          router.back();

          return;
        }

        setFormFeedback({
          variant: 'warning',
          title: 'Envio não confirmado',
          message: created === false
            ? 'A transação ainda não aparece no histórico. Tente ' +
              'novamente; o reenvio é seguro e não vai duplicar o ' +
              'lançamento.'
            : 'Não foi possível confirmar se a transação foi registrada. ' +
              'Verifique o histórico antes de tentar novamente. ' +
              'Se tentar de novo, o reenvio é seguro e não vai duplicar.',
        });

        return;
      }

      // Erros inesperados mantêm o id para que a nova tentativa seja segura.
      setFormFeedback({
        variant: 'error',
        title: 'Não foi possível salvar',
        message: error instanceof Error
          ? error.message
          : 'Ocorreu um erro ao criar a transação.',
      });
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const blocked =
    activeAccounts.length === 0 || (type === 'TRANSFER' && availableDestinations.length === 0);
  const accountOption = (account: Account) => ({
    value: account.id,
    label: account.name,
    detail: `${account.type === 'CHECKING' ? 'Conta corrente' : 'Poupança'} · ${mask(money(account.balance))}`,
  });

  if (loadingOptions) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText tone="secondary">Carregando contas e categorias</AppText>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.centered}>
        <AppText variant="heading">Não foi possível carregar os dados</AppText>
        <AppText tone="secondary" style={styles.centeredText}>{loadError}</AppText>
        <View style={styles.actions}>
          <SecondaryButton label="Voltar" onPress={() => router.back()} />
          <PrimaryButton label="Tentar de novo" iconName={ICONS.refresh} onPress={retryLoadOptions} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <IconButton name={ICONS.previous} label="Voltar" onPress={() => router.back()} disabled={submitting} />
        </View>
        <AppText variant="title" accessibilityRole="header">Nova transação</AppText>
        <AppText tone="secondary" style={styles.subtitle}>Registre uma receita, despesa ou transferência.</AppText>

        <FilterChips
          options={TYPE_OPTIONS}
          value={type}
          onChange={(next) => {
            if (!submitting) changeType(next);
          }}
          style={styles.field}
        />

        <FormLabel>Valor</FormLabel>
        <CurrencyInput
          accessibilityLabel="Valor da transação em reais"
          value={amount}
          onChangeValue={setAmount}
          style={[inputStyle, styles.amount]}
          editable={!submitting}
        />

        <FormLabel>Descrição (opcional)</FormLabel>
        <FormInput
          value={description}
          onChangeText={setDescription}
          placeholder={
            type === 'INCOME'
              ? 'Ex.: Salário'
              : type === 'TRANSFER'
                ? 'Ex.: Transferência para reserva'
                : 'Ex.: Compras no supermercado'
          }
          editable={!submitting}
          maxLength={200}
        />

        <FormLabel>{type === 'TRANSFER' ? 'Sai da conta' : 'Conta'}</FormLabel>
        {activeAccounts.length === 0 ? (
          <FormHint warning>Você precisa ter uma conta ativa para criar uma transação.</FormHint>
        ) : (
          <OptionList
            options={activeAccounts.map(accountOption)}
            value={accountId}
            onChange={(id) => {
              setAccountId(id);
              if (destinationAccountId === id) setDestinationAccountId('');
            }}
            disabled={submitting}
          />
        )}

        {type === 'TRANSFER' ? (
          <>
            <FormLabel>Entra na conta</FormLabel>
            {availableDestinations.length === 0 ? (
              <FormHint warning>Você precisa de outra conta ativa para transferir.</FormHint>
            ) : (
              <OptionList
                options={availableDestinations.map(accountOption)}
                value={destinationAccountId}
                onChange={setDestinationAccountId}
                disabled={submitting}
              />
            )}
          </>
        ) : (
          <>
            <FormLabel>Categoria (opcional)</FormLabel>
            {categories.length === 0 ? (
              <FormHint>Nenhuma categoria cadastrada.</FormHint>
            ) : (
              <FilterChips
                options={[{ value: '', label: 'Sem categoria' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
                value={categoryId}
                onChange={(id) => {
                  if (!submitting) setCategoryId(id);
                }}
                style={styles.field}
              />
            )}
          </>
        )}

        <FormNote title="Efeito no saldo">
          Transferências movimentam as duas contas. O resumo mantém os valores de receita e despesa.
        </FormNote>

        {formFeedback ? (
          <InlineFeedback
            variant={formFeedback.variant}
            title={formFeedback.title}
            message={formFeedback.message}
            style={styles.field}
          />
        ) : null}

        <View style={styles.actions}>
          <SecondaryButton label="Cancelar" onPress={() => router.back()} disabled={submitting} />
          <PrimaryButton
            label={submitting ? 'Salvando' : 'Salvar transação'}
            iconName={icon('checkmark', 'check')}
            onPress={handleSubmit}
            disabled={submitting || blocked}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const TYPE_OPTIONS: { label: string; value: FormType }[] = [
  { label: 'Despesa', value: 'EXPENSE' },
  { label: 'Receita', value: 'INCOME' },
  { label: 'Transferência', value: 'TRANSFER' },
];

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: {
      paddingHorizontal: layout.mobilePadding,
      paddingTop: 18,
      paddingBottom: 40,
      maxWidth: 720,
      width: '100%',
      alignSelf: 'center',
    },
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      gap: space.md,
      padding: space.xxl,
      backgroundColor: colors.background,
    },
    centeredText: { textAlign: 'center' },
    header: { marginLeft: -space.sm, marginBottom: space.md },
    subtitle: { marginTop: space.xs, marginBottom: space.xl },
    field: { marginBottom: space.lg },
    amount: { minHeight: 56, fontFamily: typography.amount.fontFamily, fontSize: typography.amount.fontSize, fontVariant: ['tabular-nums'] },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  });
}
