import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InvoiceEvolutionDetails } from '@/components/dashboard/invoice-evolution-details';
import { TransactionFormModal } from '@/components/transactions/transaction-form-modal';
import { AppText } from '@/components/ui/app-text';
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
  MonthSwitcher,
  parseDateKey,
  capitalize,
  PrimaryButton,
  relativeDay,
  RowIcon,
  Section,
  TransactionRow,
  transactionIcon,
} from '@/components/ui/finance';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useDashboard, type DashboardBill } from '@/hooks/use-dashboard';
import { transactionsShortcut, type TransactionsShortcutType } from '@/hooks/use-transactions-shortcut';
import type { ProjectedAgendaItem } from '@/utils/dashboard-agenda';
import { connectedBillHref } from '@/utils/open-finance-card-bills';
import { maskMoney } from '@/utils/privacy';

type Variant = 'mobile' | 'desktop';

export function DashboardView({ variant }: { variant: Variant }) {
  const desktop = variant === 'desktop';
  const [formVisible, setFormVisible] = useState(false);
  const data = useDashboard(desktop ? 6 : 4);
  const { colors } = useAppTheme();
  const { hidden, toggle } = usePrivacy();
  const router = useRouter();
  const { showToast } = useFeedback();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);

  if (data.initialLoading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary" style={{ marginTop: space.md }}>Carregando seu painel</AppText>
      </View>
    );
  }

  const openCreate = () => {
    if (data.activeAccountCount === 0) {
      showToast({
        variant: 'warning',
        title: 'Nenhuma conta ativa',
        message: 'Crie ou reative uma conta antes de registrar uma transação.',
      });
      return;
    }
    setFormVisible(true);
  };

  const monthSwitcher = (
    <MonthSwitcher month={data.selectedMonth} onChange={data.changeMonth} canGoForward={data.canGoForward} large={desktop} />
  );

  const balance = (
    <View>
      <AppText tone="secondary">Saldo em contas</AppText>
      <View style={styles.balanceRow}>
        {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
        <AppText variant="display" numeric accessibilityLabel={`Saldo em contas ${money(data.totalBalance)}`}>
          {hidden ? show('') : formatAmount(data.totalBalance)}
        </AppText>
      </View>
    </View>
  );

  const result = data.summary.result;
  const openTransactions = (type: TransactionsShortcutType) =>
    router.navigate(transactionsShortcut(type, data.selectedMonth));
  const figures = (
    <MonthFigures
      large={desktop}
      framed={!desktop}
      style={desktop ? styles.figuresDesktop : styles.figuresMobile}
      figures={[
        { label: 'Entrou', value: show(money(data.summary.income)), tone: 'income', onPress: () => openTransactions('INCOME') },
        { label: 'Saiu', value: show(money(data.summary.expense)), tone: 'expense', onPress: () => openTransactions('EXPENSE') },
        { label: 'Sobrou no mês', value: show(`${result < 0 ? '− ' : ''}${money(result)}`), tone: result < 0 ? 'expense' : 'default' },
      ]}
    />
  );

  const cardNotice = data.cardNotice ? (
    <AppText variant="label" tone="secondary" style={styles.cardNotice}>{data.cardNotice}</AppText>
  ) : null;

  const openBill = (bill: DashboardBill | undefined) => {
    if (bill?.cardId && bill.invoiceId) {
      router.push({ pathname: '/credit-cards/[id]/invoices/[invoiceId]', params: { id: bill.cardId, invoiceId: bill.invoiceId } });
    } else if (bill?.connected) {
      router.push(connectedBillHref(bill.connected.cardId, bill.connected.billId));
    } else {
      router.push('/credit-cards');
    }
  };

  const visibleAgenda = data.agenda.slice(0, desktop ? 8 : 5);
  // Atrasadas, sem vencimento ou além da agenda: só o que ainda não apareceu nela.
  const otherBills = data.bills.filter((bill) => !visibleAgenda.some((item) => item.id === bill.id));

  const agenda = (
    <Section title="Próximos 30 dias" action={{ label: 'Ver fixos', href: '/recurrences' }}>
      {data.agenda.length === 0 ? (
        <EmptyState text="Nenhum fixo ou fatura vence nos próximos 30 dias." />
      ) : (
        <ListSurface>
          {visibleAgenda.map((item, index) => (
            <AgendaRow
              key={item.id}
              item={item}
              first={index === 0}
              show={show}
              styles={styles}
              onPress={item.kind === 'bill' ? () => openBill(data.bills.find((bill) => bill.id === item.id)) : undefined}
            />
          ))}
        </ListSurface>
      )}
      {data.agenda.some((item) => item.balanceAfter !== null) ? (
        <AppText variant="label" tone="secondary" style={styles.note}>
          Saldo previsto das contas correntes, aplicando fixos e faturas por data.
        </AppText>
      ) : null}
    </Section>
  );

  const bills = otherBills.length > 0 ? (
    <Section title="Outras faturas" action={{ label: 'Cartões', href: '/credit-cards' }}>
      <ListSurface>
        {otherBills.map((bill, index) => (
          <BillRow
            key={bill.id}
            bill={bill}
            first={index === 0}
            show={show}
            styles={styles}
            onPress={() => openBill(bill)}
          />
        ))}
      </ListSurface>
    </Section>
  ) : null;

  const recent = (
    <Section title="Últimas movimentações" action={{ label: 'Ver todas', href: '/transactions' }}>
      {data.recentTransactions.length === 0 ? (
        <EmptyState text="Nenhuma movimentação ainda. Use Lançar para registrar a primeira." />
      ) : (
        <ListSurface>
          {data.recentTransactions.map((transaction, index) => (
            <TransactionRow
              key={transaction.id}
              first={index === 0}
              title={transaction.title}
              detail={[relativeDay(transaction.timestamp), transaction.detail].filter(Boolean).join(' · ')}
              detailTag={transaction.cardName ?? undefined}
              amount={transaction.amount}
              currency={transaction.currency}
              type={transaction.billPayment ? 'TRANSFER' : transaction.amount < 0 ? 'INCOME' : transaction.type}
              direction={transaction.billPayment ? 'out' : undefined}
              iconName={transaction.cardName ? ICONS.card : transactionIcon(transaction.type, transaction.categoryName)}
              tags={transaction.pending ? [{ label: 'pendente', dashed: true }] : undefined}
            />
          ))}
        </ListSurface>
      )}
    </Section>
  );

  const evolution = data.hasEvolutionData ? (
    <Section title="Faturas dos próximos meses">
      <EvolutionChart
        points={data.evolution}
        styles={styles}
        colors={colors}
        hidden={hidden}
        renderDetails={(point) => (
          <InvoiceEvolutionDetails
            key={point.key}
            month={point.key}
            total={point.total}
            entries={data.invoiceEntries}
            connectedCards={data.connectedCards}
          />
        )}
      />
    </Section>
  ) : null;

  const form = formVisible ? (
    <TransactionFormModal
      mode="create"
      accounts={data.accounts}
      categories={data.categories}
      variant={variant}
      onClose={() => {
        setFormVisible(false);
        void data.refresh();
      }}
    />
  ) : null;

  const error = data.error ? (
    <View style={styles.error}>
      <AppText variant="bodyMedium" tone="expense">Não foi possível atualizar todos os dados.</AppText>
      <AppText variant="label" tone="secondary">{data.error}</AppText>
      <Pressable accessibilityRole="button" onPress={() => void data.refresh()} style={styles.link}>
        <AppText variant="labelStrong" tone="primary">Tentar de novo</AppText>
      </Pressable>
    </View>
  ) : null;

  if (desktop) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.desktopContent}>
        <View style={styles.desktopHeader}>
          {monthSwitcher}
          <PrimaryButton label="Lançar" onPress={openCreate} />
        </View>
        {error}
        <View style={styles.band}>
          <View style={styles.bandBalance}>{balance}</View>
          {figures}
        </View>
        {cardNotice}
        <View style={styles.columns}>
          <View style={styles.mainColumn}>
            {recent}
            {evolution}
          </View>
          <View style={styles.sideColumn}>
            {agenda}
            {bills}
          </View>
        </View>
        {form}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.mobileContent}
        refreshControl={
          <RefreshControl refreshing={data.refreshing} onRefresh={() => void data.refresh()} tintColor={colors.primary} />
        }
      >
        <View style={styles.mobileTop}>
          {monthSwitcher}
          <View style={styles.row}>
            <IconButton
              name={hidden ? ICONS.eyeOff : ICONS.eye}
              label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
              onPress={toggle}
            />
            <IconButton name={ICONS.settings} label="Configurações" onPress={() => router.push('/settings')} />
          </View>
        </View>
        {error}
        {balance}
        {figures}
        {cardNotice}
        {agenda}
        {bills}
        {recent}
        {evolution}
      </ScrollView>
      <FloatingAction label="Lançar" onPress={openCreate} />
      {form}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------

type Styles = ReturnType<typeof makeStyles>;

function AgendaRow({
  item,
  first,
  show,
  styles,
  onPress,
}: {
  item: ProjectedAgendaItem;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  onPress?: () => void;
}) {
  const date = parseDateKey(item.date);
  const sign = item.kind === 'income' ? '+ ' : '− ';
  const tone = item.kind === 'income' ? 'income' : item.kind === 'bill' ? 'debt' : 'default';
  const content = (
    <>
      <View style={styles.day}>
        <AppText variant="heading" numeric>{date.getDate()}</AppText>
        <AppText variant="caption" tone="secondary">{formatShortDate(date).split(' ')[1]}</AppText>
      </View>
      <View style={styles.rowText}>
        <AppText variant="bodyMedium" numberOfLines={1}>{item.title}</AppText>
        <AppText variant="label" tone="secondary" numberOfLines={1}>{item.detail}</AppText>
      </View>
      <View style={styles.alignEnd}>
        <AppText variant="bodyStrong" tone={tone} numeric>{show(`${sign}${money(item.amount, item.currency)}`)}</AppText>
        {item.balanceAfter !== null ? (
          <AppText variant="caption" tone="secondary" numeric>
            {show(`saldo ${item.balanceAfter < 0 ? '− ' : ''}${money(item.balanceAfter)}`)}
          </AppText>
        ) : (
          <AppText variant="caption" tone="secondary">na fatura</AppText>
        )}
      </View>
    </>
  );
  if (!onPress) return <View style={[styles.listRow, !first && styles.listRowBorder]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, !first && styles.listRowBorder, pressed && { opacity: 0.7 }]}
    >
      {content}
    </Pressable>
  );
}

function BillRow({
  bill,
  first,
  show,
  styles,
  onPress,
}: {
  bill: DashboardBill;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  onPress: () => void;
}) {
  const due = bill.dueDate ? `Vence ${formatShortDate(parseDateKey(bill.dueDate))}` : 'Sem vencimento';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, !first && styles.listRowBorder, pressed && { opacity: 0.7 }]}
    >
      <RowIcon name={ICONS.card} />
      <View style={styles.rowText}>
        <AppText variant="bodyMedium" numberOfLines={1}>{bill.name}</AppText>
        <AppText variant="label" tone="secondary" numberOfLines={1}>{due} · {bill.note}</AppText>
      </View>
      <AppText variant="bodyStrong" tone="debt" numeric>{show(money(bill.amount, bill.currency))}</AppText>
    </Pressable>
  );
}

type EvolutionPoint = { key: string; total: number; estimated?: number };

function EvolutionChart({
  points,
  styles,
  colors,
  hidden,
  renderDetails,
}: {
  points: EvolutionPoint[];
  styles: Styles;
  colors: Palette;
  hidden: boolean;
  renderDetails: (point: EvolutionPoint) => ReactNode;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = points.find((point) => point.key === selectedKey) ?? null;
  const max = Math.max(...points.map((point) => point.total), 1);
  const first = points.find((point) => point.total > 0);
  const monthShort = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
  return (
    <View style={[styles.list, styles.chart]}>
      <View style={styles.bars}>
        {points.map((point) => {
          const estimated = Math.min(point.estimated ?? 0, point.total);
          const known = point.total - estimated;
          const label = monthShort.format(parseDateKey(`${point.key}-01`)).replace('.', '');
          return (
            <Pressable
              key={point.key}
              style={styles.barColumn}
              accessibilityRole="button"
              accessibilityState={{ selected: point.key === selectedKey }}
              accessibilityLabel={`${label}: ${hidden ? 'valor oculto' : money(point.total)}. Ver detalhes`}
              onPress={() => setSelectedKey((current) => (current === point.key ? null : point.key))}
            >
              <View style={[styles.barTrack, selectedKey !== null && point.key !== selectedKey && { opacity: 0.45 }]}>
                {estimated > 0 ? (
                  <View style={[styles.barEstimated, { height: `${(estimated / max) * 100}%`, borderColor: colors.primary }]} />
                ) : null}
                {known > 0 ? <View style={[styles.barKnown, { height: `${(known / max) * 100}%` }]} /> : null}
              </View>
              <AppText variant="caption" tone={point.key === selectedKey ? 'default' : 'secondary'}>{label}</AppText>
            </Pressable>
          );
        })}
      </View>
      {first ? (
        <AppText variant="label" tone="secondary" style={styles.chartNote}>
          {capitalize(new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(parseDateKey(`${first.key}-01`)))}:{' '}
          {hidden ? maskMoney('', true) : money(first.total)} nos cartões. A parte tracejada é estimativa. Toque num mês para ver as compras.
        </AppText>
      ) : null}
      {selected ? renderDetails(selected) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    center: { alignItems: 'center', justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    alignEnd: { alignItems: 'flex-end' },
    link: { marginTop: space.sm },

    mobileContent: { padding: layout.mobilePadding, paddingBottom: 120 },
    mobileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xxl, marginHorizontal: -space.sm },
    monthSwitcher: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs, marginTop: space.xs },
    currency: { marginRight: 2 },

    figuresMobile: { marginTop: space.xl, marginBottom: space.section },
    figuresDesktop: { flex: 3 },

    section: { marginBottom: space.section },
    sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm + 2 },
    list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 60 },
    listRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    day: { width: 36, alignItems: 'center' },
    pending: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.textSecondary, borderRadius: radius.sm, paddingHorizontal: 6 },
    // Sobe para junto dos totais, que já reservam o espaço da seção.
    cardNotice: { marginTop: -space.lg, marginBottom: space.xl },
    note: { marginTop: space.sm },
    empty: { padding: space.lg },
    error: { gap: space.xs, padding: space.lg, marginBottom: space.xl, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },

    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: layout.touchTarget,
      paddingHorizontal: space.lg + 2,
      borderRadius: radius.lg,
      backgroundColor: colors.primary,
    },
    fab: { position: 'absolute', right: layout.mobilePadding, bottom: space.xl },

    chart: { padding: space.xl },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg, height: 150 },
    barColumn: { flex: 1, alignItems: 'center', gap: space.sm, height: '100%' },
    barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
    barKnown: { width: '100%', backgroundColor: colors.primary, borderBottomLeftRadius: 0, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
    barEstimated: { width: '100%', borderWidth: 1.5, borderStyle: 'dashed', borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: colors.primarySoft },
    chartNote: { marginTop: space.md },

    desktopContent: { padding: layout.desktopPadding, width: '100%', maxWidth: layout.desktopMaxWidth, alignSelf: 'center' },
    desktopHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xxl },
    band: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg + 2,
      paddingVertical: space.xl,
      paddingHorizontal: space.xxl,
      marginBottom: space.section + 4,
      gap: space.xxl,
    },
    bandBalance: { flex: 2 },
    columns: { flexDirection: 'row', gap: space.section + 4, alignItems: 'flex-start' },
    mainColumn: { flex: 3, minWidth: 0 },
    sideColumn: { flex: 2, minWidth: 0 },
  });
}
