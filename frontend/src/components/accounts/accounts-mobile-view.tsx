import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CurrencyInput } from '@/components/currency-input';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { ActionSheet } from '@/components/ui/action-sheet';
import { FormInput, FormLabel, FormModal, useInputStyle } from '@/components/ui/form-modal';
import { FilterChips, SearchField } from '@/components/ui/search-field';
import { AppText } from '@/components/ui/app-text';
import {
  EmptyState,
  FloatingAction,
  formatAmount,
  icon,
  ICONS,
  IconButton,
  ListSurface,
  money,
  RowIcon,
  Tag,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useAccounts } from '@/contexts/accounts-context';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import {
  createAccount as createAccountRequest,
  deactivateAccount as deactivateAccountRequest,
  deleteAccount as deleteAccountRequest,
  reactivateAccount as reactivateAccountRequest,
  updateAccount as updateAccountRequest,
  type Account,
  type AccountType,
} from '@/services/accounts-api';
import { emptyAccountForm, formatAccountType, validateAccountForm, type AccountFormValues } from '@/utils/accounts';
import { getActiveAccounts, sumAccountBalances } from '@/utils/financial-summary';
import { maskMoney } from '@/utils/privacy';

type Filter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const FILTERS: { label: string; value: Filter }[] = [
  { label: 'Todas', value: 'ALL' },
  { label: 'Ativas', value: 'ACTIVE' },
  { label: 'Inativas', value: 'INACTIVE' },
];

const TYPE_OPTIONS: { label: string; value: AccountType }[] = [
  { label: 'Conta corrente', value: 'CHECKING' },
  { label: 'Poupança', value: 'SAVINGS' },
];

const ACCOUNT_ICONS: Record<AccountType, ReturnType<typeof icon>> = {
  CHECKING: icon('building.columns', 'account_balance'),
  SAVINGS: icon('tray', 'savings'),
};

type Confirmation = { kind: 'deactivate' | 'reactivate' | 'delete'; account: Account };

const CONFIRMATIONS = {
  deactivate: {
    title: 'Desativar conta?',
    message: (name: string) =>
      `"${name}" sai das contas ativas e do saldo total. Você pode reativá-la depois.`,
    confirmLabel: 'Desativar',
    tone: 'warning',
    request: deactivateAccountRequest,
    toast: { title: 'Conta desativada', message: 'A conta foi movida para as inativas.' },
    fallbackError: 'Não foi possível desativar a conta. Tente novamente.',
  },
  reactivate: {
    title: 'Reativar conta?',
    message: (name: string) => `"${name}" volta para as contas ativas e para o saldo total.`,
    confirmLabel: 'Reativar',
    tone: 'primary',
    request: reactivateAccountRequest,
    toast: { title: 'Conta reativada', message: 'A conta voltou para as ativas.' },
    fallbackError: 'Não foi possível reativar a conta. Tente novamente.',
  },
  delete: {
    title: 'Excluir conta?',
    message: (name: string) =>
      `"${name}" sai da lista e não pode ser reativada. As transações continuam no histórico como "Conta excluída".`,
    confirmLabel: 'Excluir',
    tone: 'danger',
    request: deleteAccountRequest,
    toast: { title: 'Conta excluída', message: 'As transações continuam no histórico.' },
    fallbackError: 'Não foi possível excluir a conta. Tente novamente.',
  },
} as const;

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR');
}

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}

/** Contas no celular: saldo total, busca, filtros e lista com ações por conta. */
export function AccountsMobileView() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inputStyle = useInputStyle();
  const show = (value: string) => maskMoney(value, hidden);
  const { accounts, loading, error: loadError, refreshAccounts } = useAccounts();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [menuAccount, setMenuAccount] = useState<Account | null>(null);
  // Uma alteração por vez: evita duplo toque enquanto a API responde.
  const mutationInProgress = useRef(false);

  const [form, setForm] = useState<{ editingId: string | null; values: AccountFormValues } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');

  const reloadAccounts = useCallback(async () => {
    await refreshAccounts().catch(() => {
      // O erro fica disponível no estado do contexto.
    });
  }, [refreshAccounts]);

  useFocusEffect(
    useCallback(() => {
      void reloadAccounts();
      // O backend pode gerar lançamentos recorrentes com a tela aberta.
      const intervalId = setInterval(() => {
        void refreshAccounts({ silent: true }).catch(() => {
          // O erro fica disponível no estado do contexto.
        });
      }, 10_000);
      return () => clearInterval(intervalId);
    }, [reloadAccounts, refreshAccounts]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await reloadAccounts();
    setRefreshing(false);
  };

  const activeAccounts = useMemo(() => getActiveAccounts(accounts), [accounts]);
  const totalBalance = useMemo(() => sumAccountBalances(activeAccounts), [activeAccounts]);
  const inactiveCount = accounts.length - activeAccounts.length;

  const visibleAccounts = useMemo(() => {
    const search = normalize(query);
    return accounts.filter(
      (account) =>
        (filter === 'ALL' || account.status === filter) && (!search || normalize(account.name).includes(search)),
    );
  }, [accounts, filter, query]);

  const busy = saving || confirming;

  const openCreate = () => {
    setFormError('');
    setForm({ editingId: null, values: emptyAccountForm });
  };

  const openEdit = (account: Account) => {
    setMenuAccount(null);
    setFormError('');
    setForm({ editingId: account.id, values: { name: account.name, type: account.type, openingBalance: 0 } });
  };

  const closeForm = () => {
    if (!saving) setForm(null);
  };

  const updateForm = (values: Partial<AccountFormValues>) => {
    setForm((current) => current && { ...current, values: { ...current.values, ...values } });
    setFormError('');
  };

  async function saveAccount() {
    if (!form || mutationInProgress.current) return;
    const isEditing = form.editingId !== null;
    const validationError = validateAccountForm(form.values, { isEditing });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const name = form.values.name.trim();
    mutationInProgress.current = true;
    setSaving(true);
    setFormError('');
    try {
      if (form.editingId) {
        await updateAccountRequest(form.editingId, { name, type: form.values.type });
      } else {
        await createAccountRequest({ name, type: form.values.type, openingBalance: form.values.openingBalance, currency: 'BRL' });
      }
      setForm(null);
      setQuery('');
      setFilter('ALL');
      await reloadAccounts();
      showToast({
        variant: 'success',
        title: isEditing ? 'Conta atualizada' : 'Conta criada',
        message: isEditing ? 'As alterações foram salvas.' : 'A conta já está disponível para uso.',
      });
    } catch (cause) {
      setFormError(errorMessage(cause, 'Não foi possível salvar a conta.'));
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  }

  const askConfirmation = (next: Confirmation) => {
    setMenuAccount(null);
    if (busy) return;
    setConfirmationError('');
    setConfirmation(next);
  };

  async function confirm() {
    if (!confirmation || mutationInProgress.current) return;
    const config = CONFIRMATIONS[confirmation.kind];
    mutationInProgress.current = true;
    setConfirming(true);
    setConfirmationError('');
    try {
      await config.request(confirmation.account.id);
      setConfirmation(null);
      await reloadAccounts();
      showToast({ variant: 'success', ...config.toast });
    } catch (cause) {
      setConfirmationError(errorMessage(cause, config.fallbackError));
    } finally {
      mutationInProgress.current = false;
      setConfirming(false);
    }
  }

  const closeConfirmation = () => {
    if (!confirming) setConfirmation(null);
  };

  const searching = query.trim().length > 0 || filter !== 'ALL';

  let list;
  if (loading && accounts.length === 0) {
    list = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando contas</AppText>
      </View>
    );
  } else if (loadError) {
    list = (
      <EmptyState
        title="Não foi possível carregar as contas"
        text={loadError}
        action={
          <Pressable accessibilityRole="button" onPress={() => void reloadAccounts()} style={styles.link}>
            <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
          </Pressable>
        }
      />
    );
  } else if (visibleAccounts.length === 0) {
    list = (
      <EmptyState
        title={
          query.trim()
            ? 'Nada encontrado'
            : filter === 'ACTIVE'
              ? 'Nenhuma conta ativa'
              : filter === 'INACTIVE'
                ? 'Nenhuma conta inativa'
                : 'Nenhuma conta cadastrada'
        }
        text={searching ? 'Tente outro nome ou outro filtro.' : 'Use Nova conta para cadastrar onde seu dinheiro está.'}
      />
    );
  } else {
    list = (
      <ListSurface>
        {visibleAccounts.map((account, index) => {
          const active = account.status === 'ACTIVE';
          const balance = show(`${account.balance < 0 ? '− ' : ''}${money(account.balance)}`);
          return (
            <View key={account.id} style={[styles.row, index > 0 && styles.rowBorder, !active && styles.inactive]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${account.name}, ${balance}. Ver movimentações`}
                onPress={() => router.push({ pathname: '/accounts/[id]', params: { id: account.id } })}
                style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
              >
                <RowIcon name={ACCOUNT_ICONS[account.type]} />
                <View style={styles.rowText}>
                  <View style={styles.inline}>
                    <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{account.name}</AppText>
                    {!active ? <Tag label="inativa" dashed /> : null}
                  </View>
                  <AppText variant="label" tone="secondary" numberOfLines={1}>
                    {formatAccountType(account.type)}
                    {account.source === 'OPEN_FINANCE' ? ', Open Finance' : ''}
                  </AppText>
                </View>
                <AppText
                  variant="bodyStrong"
                  tone={!active ? 'secondary' : account.balance < 0 ? 'expense' : 'default'}
                  numeric
                >
                  {balance}
                </AppText>
              </Pressable>
              <IconButton
                name={ICONS.more}
                label={`Ações de ${account.name}`}
                onPress={() => setMenuAccount(account)}
                disabled={busy}
              />
            </View>
          );
        })}
      </ListSurface>
    );
  }

  const confirmationConfig = confirmation ? CONFIRMATIONS[confirmation.kind] : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          <AppText variant="title" accessibilityRole="header">Contas</AppText>
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        </View>

        <View style={styles.hero}>
          <AppText tone="secondary">Saldo das contas ativas</AppText>
          <View style={styles.balanceRow}>
            {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText
              variant="display"
              tone={totalBalance < 0 ? 'expense' : 'default'}
              numeric
              accessibilityLabel={`Saldo das contas ativas ${money(totalBalance)}`}
            >
              {hidden ? show('') : `${totalBalance < 0 ? '− ' : ''}${formatAmount(Math.abs(totalBalance))}`}
            </AppText>
          </View>
          <AppText variant="label" tone="secondary" numeric>
            {activeAccounts.length} {activeAccounts.length === 1 ? 'conta ativa' : 'contas ativas'}
            {inactiveCount > 0 ? `, ${inactiveCount} ${inactiveCount === 1 ? 'inativa' : 'inativas'}` : ''}
          </AppText>
        </View>

        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Buscar pelo nome da conta"
          label="Buscar contas"
          style={styles.searchSpacing}
        />

        <FilterChips options={FILTERS} value={filter} onChange={setFilter} style={styles.filters} />

        {list}
      </ScrollView>

      <FloatingAction label="Nova conta" onPress={openCreate} />

      <ActionSheet
        title={menuAccount?.name ?? null}
        onClose={() => setMenuAccount(null)}
        actions={
          !menuAccount
            ? []
            : menuAccount.status === 'ACTIVE'
              ? [
                  { label: 'Editar', onPress: () => openEdit(menuAccount) },
                  { label: 'Desativar', danger: true, onPress: () => askConfirmation({ kind: 'deactivate', account: menuAccount }) },
                ]
              : [
                  { label: 'Reativar', onPress: () => askConfirmation({ kind: 'reactivate', account: menuAccount }) },
                  { label: 'Excluir', danger: true, onPress: () => askConfirmation({ kind: 'delete', account: menuAccount }) },
                ]
        }
      />

      <FormModal
        visible={form !== null}
        title={form?.editingId ? 'Editar conta' : 'Nova conta'}
        error={formError}
        saving={saving}
        submitLabel={form?.editingId ? 'Salvar alterações' : 'Criar conta'}
        submitIcon={form?.editingId ? icon('checkmark', 'check') : ICONS.add}
        onSubmit={() => void saveAccount()}
        onClose={closeForm}
      >
        {form ? (
          <>
            <FormLabel>Nome</FormLabel>
            <FormInput
              accessibilityLabel="Nome da conta"
              value={form.values.name}
              onChangeText={(name) => updateForm({ name })}
              placeholder="Ex.: Conta principal"
              autoCapitalize="sentences"
              maxLength={80}
            />

            <FormLabel>Tipo</FormLabel>
            <FilterChips
              options={TYPE_OPTIONS}
              value={form.values.type}
              onChange={(type) => updateForm({ type })}
              style={styles.typeOptions}
            />

            {form.editingId ? null : (
              <>
                <FormLabel>Saldo inicial</FormLabel>
                <CurrencyInput
                  accessibilityLabel="Saldo inicial em reais"
                  style={[inputStyle, styles.numeric]}
                  value={form.values.openingBalance}
                  onChangeValue={(openingBalance) => updateForm({ openingBalance })}
                  returnKeyType="done"
                />
                <AppText variant="label" tone="secondary" style={styles.hint}>
                  Quanto a conta tem hoje. Use zero ou um valor positivo.
                </AppText>
              </>
            )}
          </>
        ) : null}
      </FormModal>

      <ConfirmDialog
        visible={confirmation !== null}
        title={confirmationConfig?.title ?? ''}
        message={confirmation && confirmationConfig ? confirmationConfig.message(confirmation.account.name) : ''}
        confirmLabel={confirmationConfig?.confirmLabel ?? ''}
        tone={confirmationConfig?.tone ?? 'primary'}
        loading={confirming}
        error={confirmationError}
        onConfirm={() => void confirm()}
        onCancel={closeConfirmation}
      />
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: 120 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginRight: -space.sm },
    hero: { marginTop: space.xl, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    searchSpacing: { marginTop: space.xxl },
    filters: { marginTop: space.md, marginBottom: space.xxl },
    row: { flexDirection: 'row', alignItems: 'center', paddingRight: space.sm },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingVertical: space.md,
      paddingLeft: space.lg,
      paddingRight: space.xs,
    },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    inactive: { opacity: 0.75 },
    pressed: { opacity: 0.7 },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
    numeric: { fontVariant: ['tabular-nums'] },
    typeOptions: { marginBottom: space.lg },
    hint: { marginTop: -space.sm, marginBottom: space.lg },
  });
}
