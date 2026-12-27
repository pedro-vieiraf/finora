import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { RecurrenceFormModal } from '@/components/recurrences/recurrence-form-modal';
import { frequencyLabel, recurrenceDescription } from '@/components/recurrences/recurrence-utils';
import { useTrackedSubscriptions } from '@/components/recurrences/tracked-subscriptions-section';
import { ActionSheet } from '@/components/ui/action-sheet';
import { AppText } from '@/components/ui/app-text';
import { FilterChips } from '@/components/ui/search-field';
import {
  EmptyState,
  FloatingAction,
  formatAmount,
  formatShortDate,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  parseDateKey,
  RowIcon,
  Section,
  signedMoney,
  Tag,
  transactionIcon,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useAccounts } from '@/contexts/accounts-context';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useRecurrences } from '@/contexts/recurrences-context';
import { useAppTheme } from '@/contexts/theme-context';
import { getCategories, type Category } from '@/services/categories-api';
import type { RecurrenceStatus } from '@/services/recurrences-api';
import type { TrackedSubscription } from '@/services/tracked-subscriptions-api';
import { maskMoney } from '@/utils/privacy';
import {
  countTrackedSubscriptions, isInterruptedSubscription, summarizeRecurrences, sumMonthlySubscriptions,
} from '@/utils/recurrence-summary';

type Filter = 'ALL' | RecurrenceStatus;

const FILTERS: { label: string; value: Filter }[] = [
  { label: 'Todas', value: 'ALL' },
  { label: 'Ativas', value: 'ACTIVE' },
  { label: 'Inativas', value: 'INACTIVE' },
];

const shortDate = (key: string) => formatShortDate(parseDateKey(key.slice(0, 10)));

/** Fixos no celular: total mensal, cobranças do Open Finance e regras manuais. */
export function RecurrencesMobileView() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { accounts, refreshAccounts } = useAccounts();
  const { recurrences, loading, error, refreshRecurrences } = useRecurrences();
  const tracked = useTrackedSubscriptions();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [menuCharge, setMenuCharge] = useState<TrackedSubscription | null>(null);

  const loadScreenData = useCallback(async () => {
    await Promise.allSettled([
      refreshRecurrences(),
      refreshAccounts(),
      getCategories().then(
        (loaded) => {
          setCategories(loaded);
          setCategoriesError('');
        },
        (cause) => setCategoriesError(cause instanceof Error ? cause.message : 'Não foi possível carregar as categorias.'),
      ),
    ]);
  }, [refreshAccounts, refreshRecurrences]);

  useFocusEffect(
    useCallback(() => {
      void loadScreenData();
    }, [loadScreenData]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadScreenData(), tracked.refresh()]);
    setRefreshing(false);
  };

  const activeAccounts = useMemo(() => accounts.filter((account) => account.status === 'ACTIVE'), [accounts]);
  const accountNames = useMemo(() => new Map(accounts.map((account) => [account.id, account.name])), [accounts]);
  const categoryNames = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories]);
  const summary = useMemo(() => summarizeRecurrences(recurrences), [recurrences]);
  const monthlyTotal = sumMonthlySubscriptions(summary.monthlyExpenseTotal, tracked.subscriptions);
  const trackedCount = countTrackedSubscriptions(tracked.subscriptions);
  const totalLoading = (loading && recurrences.length === 0) || (!tracked.loaded && !tracked.unavailable);

  const visible = useMemo(
    () => (filter === 'ALL' ? recurrences : recurrences.filter((recurrence) => recurrence.status === filter)),
    [filter, recurrences],
  );

  const openCreate = () => {
    if (activeAccounts.length === 0) {
      showToast({
        variant: 'warning',
        title: 'Nenhuma conta ativa',
        message: 'Crie ou reative uma conta antes de cadastrar um fixo.',
      });
      return;
    }
    setFormVisible(true);
  };

  let rules;
  if (loading && recurrences.length === 0) {
    rules = (
      <View style={styles.status}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary">Carregando fixos</AppText>
      </View>
    );
  } else if (error) {
    rules = (
      <EmptyState
        title="Não foi possível carregar os fixos"
        text={error}
        action={
          <Pressable accessibilityRole="button" onPress={() => void loadScreenData()} style={styles.link}>
            <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
          </Pressable>
        }
      />
    );
  } else if (visible.length === 0) {
    rules = (
      <EmptyState
        title={recurrences.length === 0 ? 'Nenhum fixo cadastrado' : 'Nada neste filtro'}
        text={
          recurrences.length === 0
            ? 'Cadastre uma conta de luz, um aluguel ou um salário para que o lançamento seja criado sozinho na data.'
            : 'Escolha outro filtro para ver as regras.'
        }
      />
    );
  } else {
    rules = (
      <ListSurface>
        {visible.map((recurrence, index) => {
          const active = recurrence.status === 'ACTIVE';
          const title = recurrenceDescription(recurrence);
          const category = recurrence.categoryId ? categoryNames.get(recurrence.categoryId) ?? null : null;
          const amount = show(signedMoney(recurrence.amount, recurrence.type, recurrence.currency));
          return (
            <Pressable
              key={recurrence.id}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${amount}. Ver detalhes`}
              onPress={() => router.push({ pathname: '/recurrences/[id]', params: { id: recurrence.id } })}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, !active && styles.inactive, pressed && styles.pressed]}
            >
              <RowIcon name={transactionIcon(recurrence.type, category)} />
              <View style={styles.rowText}>
                <View style={styles.inline}>
                  <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{title}</AppText>
                  {!active ? <Tag label="inativa" dashed /> : null}
                </View>
                <AppText variant="label" tone="secondary" numberOfLines={1}>
                  {frequencyLabel(recurrence.frequency)}, {accountNames.get(recurrence.accountId) ?? 'conta excluída'}
                </AppText>
              </View>
              <View style={styles.amount}>
                <AppText
                  variant="bodyStrong"
                  tone={!active ? 'secondary' : recurrence.type === 'INCOME' ? 'income' : 'expense'}
                  numeric
                >
                  {amount}
                </AppText>
                {active ? (
                  <AppText variant="label" tone="secondary" numeric>{shortDate(recurrence.nextOccurrence)}</AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ListSurface>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          <AppText variant="title" accessibilityRole="header">Fixos</AppText>
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        </View>

        <View style={styles.hero}>
          <AppText tone="secondary">Despesas fixas por mês</AppText>
          <View style={styles.balanceRow}>
            {!hidden && !totalLoading ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText variant="display" numeric accessibilityLabel={`Despesas fixas por mês ${money(monthlyTotal)}`}>
              {totalLoading ? '…' : hidden ? show('') : formatAmount(monthlyTotal)}
            </AppText>
          </View>
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            { label: 'Fixos ativos', value: String(summary.activeCount + trackedCount.active), tone: 'default' },
            { label: `Vencem em ${summary.upcomingWindowDays} dias`, value: String(summary.upcomingCount + trackedCount.upcoming), tone: 'default' },
          ]}
        />
        <AppText variant="label" tone="secondary" style={styles.note}>
          {tracked.unavailable
            ? 'Estimativa parcial: as cobranças do Open Finance não puderam ser atualizadas.'
            : 'Soma as despesas mensais ativas em reais e as cobranças acompanhadas pelo Open Finance.'}
        </AppText>

        {categoriesError ? (
          <InlineFeedback variant="warning" title="Categorias indisponíveis" message={categoriesError} style={styles.feedback} />
        ) : null}

        {tracked.unavailable ? (
          <InlineFeedback variant="warning" message="Não foi possível atualizar as cobranças." style={styles.feedback} />
        ) : null}

        {tracked.subscriptions.length > 0 ? (
          <Section title="Cobranças do Open Finance">
            <ListSurface>
              {tracked.subscriptions.map((charge, index) => (
                <View key={charge.id} style={[styles.row, styles.rowWithMenu, index > 0 && styles.rowBorder]}>
                  <RowIcon name={charge.source === 'CARD' ? ICONS.card : transactionIcon('EXPENSE', charge.description)} />
                  <View style={styles.rowText}>
                    <View style={styles.inline}>
                      <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{charge.description}</AppText>
                      {!charge.sourceAvailable ? <Tag label="desatualizada" dashed /> : null}
                    </View>
                    <AppText variant="label" tone="secondary" numberOfLines={1}>
                      {isInterruptedSubscription(charge)
                        ? `Última em ${shortDate(charge.lastChargeDate)}`
                        : `${charge.source === 'CARD' ? 'Cartão' : 'Conta'} ${charge.accountLabel}`}
                    </AppText>
                  </View>
                  <View style={styles.amount}>
                    <AppText variant="bodyStrong" tone="expense" numeric>
                      {show(signedMoney(charge.amount, 'EXPENSE', charge.currency))}
                    </AppText>
                    <AppText variant="label" tone="secondary" numeric>
                      {isInterruptedSubscription(charge) ? 'fora do total' : `prevista ${shortDate(charge.nextChargeDate)}`}
                    </AppText>
                  </View>
                  <IconButton name={ICONS.more} label={`Ações de ${charge.description}`} onPress={() => setMenuCharge(charge)} />
                </View>
              ))}
            </ListSurface>
          </Section>
        ) : null}

        <Section title="Suas regras">
          <FilterChips options={FILTERS} value={filter} onChange={setFilter} style={styles.filters} />
          {rules}
        </Section>

        <AppText variant="label" tone="secondary">
          As regras criam o lançamento sozinhas na data programada. Toque em uma regra para ver o histórico.
        </AppText>
      </ScrollView>

      <FloatingAction label="Novo fixo" onPress={openCreate} />

      <ActionSheet
        title={menuCharge?.description ?? null}
        onClose={() => setMenuCharge(null)}
        actions={
          menuCharge
            ? [
                {
                  label: 'Parar de acompanhar',
                  danger: true,
                  onPress: () => {
                    setMenuCharge(null);
                    void tracked.stopTracking(menuCharge.id);
                  },
                },
              ]
            : []
        }
      />

      {formVisible ? (
        <RecurrenceFormModal
          accounts={activeAccounts}
          categories={categories}
          onClose={() => setFormVisible(false)}
          onSaved={() => void loadScreenData()}
        />
      ) : null}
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
    figures: { marginTop: space.lg },
    note: { marginTop: space.sm, marginBottom: space.xxl },
    feedback: { marginBottom: space.lg },
    filters: { marginBottom: space.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingVertical: space.md,
      paddingHorizontal: space.lg,
    },
    rowWithMenu: { paddingRight: space.sm },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    amount: { alignItems: 'flex-end', gap: 1 },
    inactive: { opacity: 0.75 },
    pressed: { opacity: 0.7 },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    link: { marginTop: space.sm, alignSelf: 'flex-start' },
  });
}
