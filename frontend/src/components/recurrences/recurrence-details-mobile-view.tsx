import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { RecurrenceFormModal } from '@/components/recurrences/recurrence-form-modal';
import { frequencyLabel, recurrenceDescription } from '@/components/recurrences/recurrence-utils';
import { ActionSheet } from '@/components/ui/action-sheet';
import { AppText } from '@/components/ui/app-text';
import {
  EmptyState,
  formatAmount,
  formatShortDate,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  parseDateKey,
  PrimaryButton,
  relativeDay,
  Section,
  Tag,
  TransactionRow,
  transactionIcon,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useAccounts } from '@/contexts/accounts-context';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useTransactions } from '@/contexts/transactions-context';
import { getCategories, type Category } from '@/services/categories-api';
import { maskMoney } from '@/utils/privacy';
import { sortTransactionsByTimestampDescending } from '@/utils/transaction-sort';

type ConfirmAction = 'cancel' | 'delete' | null;

const shortDate = (key: string) => formatShortDate(parseDateKey(key.slice(0, 10)));

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}

/** Detalhe de um fixo: valor, próximas datas, regra e lançamentos que ela já gerou. */
export function RecurrenceDetailsMobileView() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { showToast } = useFeedback();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { accounts, refreshAccounts } = useAccounts();
  const { transactions, refreshTransactions, loading: transactionsLoading, error: transactionsError } = useTransactions();
  const {
    recurrences,
    loading: recurrencesLoading,
    error,
    refreshRecurrences,
    cancelRecurrence,
    activateRecurrence,
    deleteRecurrence,
  } = useRecurrences();

  const [categories, setCategories] = useState<Category[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const refreshInFlight = useRef(false);

  const recurrence = useMemo(() => recurrences.find((item) => item.id === id), [id, recurrences]);
  const categoryNames = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories]);

  const refreshDetails = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    await Promise.allSettled([
      refreshRecurrences(),
      refreshAccounts(),
      refreshTransactions(),
      getCategories().then(setCategories),
    ]);
    refreshInFlight.current = false;
    setHasLoadedOnce(true);
  }, [refreshAccounts, refreshRecurrences, refreshTransactions]);

  useFocusEffect(
    useCallback(() => {
      void refreshDetails();
    }, [refreshDetails]),
  );

  const generated = useMemo(
    () => sortTransactionsByTimestampDescending(transactions.filter((transaction) => transaction.recurrenceId === id)),
    [id, transactions],
  );

  async function runConfirmAction() {
    if (!recurrence || !confirmAction || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      if (confirmAction === 'cancel') {
        await cancelRecurrence(recurrence.id);
        showToast({ variant: 'success', title: 'Fixo cancelado', message: 'Nenhum novo lançamento será criado.' });
        setConfirmAction(null);
      } else {
        await deleteRecurrence(recurrence.id);
        showToast({ variant: 'success', title: 'Fixo excluído', message: 'Os lançamentos já criados foram mantidos.' });
        setConfirmAction(null);
        router.back();
      }
    } catch (cause) {
      setActionError(errorMessage(cause, 'Não foi possível concluir a operação.'));
    } finally {
      setActionLoading(false);
    }
  }

  async function reactivate() {
    if (!recurrence || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await activateRecurrence(recurrence.id);
      showToast({ variant: 'success', title: 'Fixo reativado', message: 'Os próximos lançamentos voltam a ser criados.' });
    } catch (cause) {
      setActionError(errorMessage(cause, 'Não foi possível reativar o fixo.'));
    } finally {
      setActionLoading(false);
    }
  }

  const askConfirm = (action: Exclude<ConfirmAction, null>) => {
    setMenuOpen(false);
    setActionError(null);
    setConfirmAction(action);
  };

  const topBar = (
    <View style={styles.top}>
      <IconButton name={ICONS.previous} label="Voltar" onPress={() => router.back()} />
      <View style={styles.topActions}>
        <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        {recurrence ? (
          <IconButton name={ICONS.more} label="Ações do fixo" onPress={() => setMenuOpen(true)} disabled={actionLoading} />
        ) : null}
      </View>
    </View>
  );

  if (!recurrence) {
    const loading = !hasLoadedOnce || recurrencesLoading;
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.content}>
          {topBar}
          {loading ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando fixo</AppText>
            </View>
          ) : (
            <View style={styles.missing}>
              <EmptyState
                title={error ? 'Não foi possível carregar o fixo' : 'Fixo não encontrado'}
                text={error ?? 'Ele pode ter sido excluído.'}
              />
              {error ? <PrimaryButton label="Tentar de novo" iconName={ICONS.refresh} onPress={() => void refreshDetails()} /> : null}
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const active = recurrence.status === 'ACTIVE';
  const isIncome = recurrence.type === 'INCOME';
  const title = recurrenceDescription(recurrence);
  const accountName = accounts.find((account) => account.id === recurrence.accountId)?.name ?? 'Conta excluída';
  const categoryName = recurrence.categoryId ? categoryNames.get(recurrence.categoryId) ?? null : null;
  const iconName = transactionIcon(recurrence.type, categoryName);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        {topBar}

        <View style={styles.inline}>
          <AppText variant="title" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>{title}</AppText>
          {!active ? <Tag label="inativo" dashed /> : null}
        </View>
        <AppText tone="secondary" style={styles.subtitle}>
          {isIncome ? 'Receita' : 'Despesa'} {frequencyLabel(recurrence.frequency).toLocaleLowerCase('pt-BR')}, {accountName}
        </AppText>

        <View style={styles.hero}>
          <AppText tone="secondary">Valor de cada lançamento</AppText>
          <View style={styles.balanceRow}>
            {!hidden && recurrence.currency === 'BRL' ? (
              <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText>
            ) : null}
            <AppText
              variant="display"
              tone={isIncome ? 'income' : 'default'}
              numeric
              accessibilityLabel={`Valor de cada lançamento ${money(recurrence.amount, recurrence.currency)}`}
            >
              {hidden
                ? show('')
                : recurrence.currency === 'BRL'
                  ? formatAmount(recurrence.amount)
                  : money(recurrence.amount, recurrence.currency)}
            </AppText>
          </View>
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            { label: 'Próximo', value: active ? shortDate(recurrence.nextOccurrence) : 'Pausado', tone: 'default' },
            { label: 'Começou em', value: shortDate(recurrence.startDate), tone: 'default' },
            { label: 'Categoria', value: categoryName ?? 'Sem categoria', tone: 'default' },
          ]}
        />

        {error ? <InlineFeedback variant="error" title="Não foi possível atualizar" message={error} style={styles.feedback} /> : null}
        {actionError && !confirmAction ? <InlineFeedback variant="error" message={actionError} style={styles.feedback} /> : null}

        {!active ? (
          <View style={styles.paused}>
            <AppText tone="secondary" style={styles.shrink}>Este fixo está pausado e não cria novos lançamentos.</AppText>
            <PrimaryButton label="Reativar" iconName={ICONS.refresh} onPress={() => void reactivate()} />
          </View>
        ) : null}

        <Section
          title="Lançamentos criados"
          aside={<AppText variant="label" tone="secondary" numeric>{generated.length}</AppText>}
        >
          {transactionsLoading && generated.length === 0 ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando lançamentos</AppText>
            </View>
          ) : transactionsError ? (
            <EmptyState title="Não foi possível carregar os lançamentos" text={transactionsError} />
          ) : generated.length === 0 ? (
            <EmptyState text="O primeiro lançamento aparece aqui quando chegar a data." />
          ) : (
            <ListSurface>
              {generated.map((transaction, index) => (
                <TransactionRow
                  key={transaction.id}
                  first={index === 0}
                  title={transaction.description?.trim() || title}
                  detail={relativeDay(transaction.timestamp)}
                  amount={transaction.amount}
                  currency={transaction.currency}
                  type={transaction.type}
                  iconName={iconName}
                />
              ))}
            </ListSurface>
          )}
        </Section>

        <AppText variant="label" tone="secondary">
          Cancelar pausa os próximos lançamentos. Excluir apaga a regra. Nos dois casos, os lançamentos já criados continuam no
          histórico.
        </AppText>
      </ScrollView>

      <ActionSheet
        title={menuOpen ? title : null}
        onClose={() => setMenuOpen(false)}
        actions={[
          {
            label: 'Editar',
            onPress: () => {
              setMenuOpen(false);
              setFormVisible(true);
            },
          },
          active
            ? { label: 'Cancelar fixo', onPress: () => askConfirm('cancel') }
            : {
                label: 'Reativar',
                onPress: () => {
                  setMenuOpen(false);
                  void reactivate();
                },
              },
          { label: 'Excluir', danger: true, onPress: () => askConfirm('delete') },
        ]}
      />

      {formVisible ? (
        <RecurrenceFormModal
          recurrence={recurrence}
          accounts={accounts.filter((account) => account.status === 'ACTIVE')}
          categories={categories}
          onClose={() => setFormVisible(false)}
          onSaved={() => void refreshDetails()}
        />
      ) : null}

      <ConfirmDialog
        visible={confirmAction !== null}
        title={confirmAction === 'delete' ? 'Excluir fixo?' : 'Cancelar fixo?'}
        message={
          confirmAction === 'delete'
            ? 'A regra será apagada. Os lançamentos já criados continuam no histórico.'
            : 'Nenhum novo lançamento será criado. Os já criados continuam no histórico, e você pode reativar depois.'
        }
        confirmLabel={confirmAction === 'delete' ? 'Excluir' : 'Cancelar fixo'}
        cancelLabel="Voltar"
        tone={confirmAction === 'delete' ? 'danger' : 'primary'}
        loading={actionLoading}
        error={actionError}
        onConfirm={() => void runConfirmAction()}
        onCancel={() => {
          if (actionLoading) return;
          setConfirmAction(null);
          setActionError(null);
        }}
      />
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: space.page },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginLeft: -space.sm,
      marginRight: -space.sm,
      marginBottom: space.md,
    },
    topActions: { flexDirection: 'row', alignItems: 'center' },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    subtitle: { marginTop: space.xs },
    hero: { marginTop: space.xl, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    figures: { marginTop: space.lg, marginBottom: space.xxl },
    feedback: { marginBottom: space.lg },
    paused: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xxl },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    missing: { gap: space.lg, alignItems: 'flex-start' },
  });
}
