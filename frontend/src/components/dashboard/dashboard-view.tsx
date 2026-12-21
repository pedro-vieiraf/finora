import { useRouter, type Href } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { InvoiceEvolutionDetails } from '@/components/dashboard/invoice-evolution-details';
import { TransactionFormModal } from '@/components/transactions/transaction-form-modal';
import { AppText } from '@/components/ui/app-text';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useDashboard, type DashboardBill, type DashboardTransaction } from '@/hooks/use-dashboard';
import type { ProjectedAgendaItem } from '@/utils/dashboard-agenda';
import { maskMoney } from '@/utils/privacy';

type Variant = 'mobile' | 'desktop';
type IconName = SymbolViewProps['name'];

const icon = (ios: string, material: string) => ({ ios, android: material, web: material }) as IconName;

const ICONS = {
  previous: icon('chevron.left', 'chevron_left'),
  next: icon('chevron.right', 'chevron_right'),
  eye: icon('eye', 'visibility'),
  eyeOff: icon('eye.slash', 'visibility_off'),
  settings: icon('gearshape', 'settings'),
  add: icon('plus', 'add'),
  card: icon('creditcard', 'credit_card'),
  income: icon('arrow.down', 'south'),
  expense: icon('arrow.up.right', 'north_east'),
  transfer: icon('arrow.left.arrow.right', 'swap_horiz'),
};

/** Ícone pela categoria, quando o nome é conhecido. */
const CATEGORY_ICONS: [RegExp, IconName][] = [
  [/aliment|restaur|comida|lanche/i, icon('fork.knife', 'restaurant')],
  [/mercado/i, icon('cart', 'shopping_cart')],
  [/transporte|combust|uber|carro/i, icon('car', 'directions_car')],
  [/moradia|aluguel|casa|condom/i, icon('house', 'home')],
  [/saúde|saude|farm/i, icon('cross.case', 'medical_services')],
  [/lazer|cinema/i, icon('film', 'theaters')],
  [/educa|curso/i, icon('book', 'school')],
  [/assinatura|streaming/i, icon('play.rectangle', 'subscriptions')],
  [/salário|salario/i, ICONS.income],
];

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const amountFormatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function money(value: number, currency = 'BRL') {
  const formatted = amountFormatter.format(Math.abs(value));
  return currency === 'BRL' ? `R$ ${formatted}` : `${currency} ${formatted}`;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function parseDateKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** "5 jan", sem ponto da abreviação. */
function formatShortDate(date: Date) {
  return shortDate.format(date).replace('.', '').replace(' de ', ' ');
}

function relativeDay(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(date)) / 86_400_000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return formatShortDate(date);
}

function transactionIcon(transaction: DashboardTransaction): IconName {
  if (transaction.type === 'TRANSFER') return ICONS.transfer;
  if (transaction.type === 'INCOME') return ICONS.income;
  const match = CATEGORY_ICONS.find(([pattern]) => pattern.test(transaction.categoryName ?? ''));
  return match?.[1] ?? ICONS.expense;
}

// ---------------------------------------------------------------------------

export function DashboardView({ variant }: { variant: Variant }) {
  const desktop = variant === 'desktop';
  const [formVisible, setFormVisible] = useState(false);
  const onCreateTransaction = () => setFormVisible(true);
  const data = useDashboard(desktop ? 6 : 4);
  const { colors } = useAppTheme();
  const { hidden, toggle } = usePrivacy();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const monthLabel = capitalize(monthFormatter.format(data.selectedMonth));

  if (data.initialLoading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={colors.primary} />
        <AppText tone="secondary" style={{ marginTop: space.md }}>Carregando seu painel</AppText>
      </View>
    );
  }

  const monthSwitcher = (
    <View style={styles.monthSwitcher}>
      <IconButton
        name={ICONS.previous}
        label="Mês anterior"
        onPress={() => data.changeMonth(-1)}
        colors={colors}
      />
      <AppText variant={desktop ? 'title' : 'bodyStrong'} accessibilityRole="header">
        {monthLabel}
      </AppText>
      <IconButton
        name={ICONS.next}
        label="Próximo mês"
        onPress={() => data.changeMonth(1)}
        disabled={!data.canGoForward}
        colors={colors}
      />
    </View>
  );

  const balance = (
    <View>
      <AppText tone="secondary">Saldo em contas</AppText>
      <View style={styles.balanceRow}>
        {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
        <AppText variant="display" numeric accessibilityLabel={`Saldo em contas ${money(data.totalBalance)}`}>
          {hidden ? show('') : amountFormatter.format(data.totalBalance)}
        </AppText>
      </View>
    </View>
  );

  const result = data.summary.result;
  const trio = (
    <View style={[styles.trio, desktop && styles.trioDesktop]}>
      <Figure label="Entrou" value={show(money(data.summary.income))} tone="income" desktop={desktop} styles={styles} />
      <Figure label="Saiu" value={show(money(data.summary.expense))} tone="expense" desktop={desktop} styles={styles} divider />
      <Figure
        label="Sobrou no mês"
        value={show(`${result < 0 ? '− ' : ''}${money(result)}`)}
        tone={result < 0 ? 'expense' : 'default'}
        desktop={desktop}
        styles={styles}
        divider
      />
    </View>
  );

  const agenda = (
    <Section title="Próximos 30 dias" action={{ label: 'Ver fixos', href: '/recurrences' }} styles={styles}>
      {data.agenda.length === 0 ? (
        <Empty text="Nenhum fixo ou fatura vence nos próximos 30 dias." styles={styles} />
      ) : (
        <View style={styles.list}>
          {data.agenda.slice(0, desktop ? 8 : 5).map((item, index) => (
            <AgendaRow key={item.id} item={item} first={index === 0} show={show} styles={styles} />
          ))}
        </View>
      )}
      {data.agenda.some((item) => item.balanceAfter !== null) ? (
        <AppText variant="label" tone="secondary" style={styles.note}>
          Saldo previsto das contas correntes, aplicando fixos e faturas por data.
        </AppText>
      ) : null}
    </Section>
  );

  const bills = data.bills.length > 0 ? (
    <Section title="Faturas" action={{ label: 'Cartões', href: '/credit-cards' }} styles={styles}>
      <View style={styles.list}>
        {data.bills.map((bill, index) => (
          <BillRow
            key={bill.id}
            bill={bill}
            first={index === 0}
            show={show}
            styles={styles}
            colors={colors}
            onPress={() =>
              bill.cardId && bill.invoiceId
                ? router.push({
                    pathname: '/credit-cards/[id]/invoices/[invoiceId]',
                    params: { id: bill.cardId, invoiceId: bill.invoiceId },
                  })
                : router.push('/credit-cards')
            }
          />
        ))}
      </View>
    </Section>
  ) : null;

  const recent = (
    <Section title="Últimas movimentações" action={{ label: 'Ver extrato', href: '/transactions' }} styles={styles}>
      {data.recentTransactions.length === 0 ? (
        <Empty text="Nenhuma movimentação ainda. Use Lançar para registrar a primeira." styles={styles} />
      ) : (
        <View style={styles.list}>
          {data.recentTransactions.map((transaction, index) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              first={index === 0}
              show={show}
              styles={styles}
              colors={colors}
            />
          ))}
        </View>
      )}
    </Section>
  );

  const evolution = data.hasEvolutionData ? (
    <Section title="Faturas dos próximos meses" styles={styles}>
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
          <PrimaryButton label="Lançar" onPress={onCreateTransaction} styles={styles} colors={colors} />
        </View>
        {error}
        <View style={styles.band}>
          <View style={styles.bandBalance}>{balance}</View>
          {trio}
        </View>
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
              colors={colors}
            />
            <IconButton name={ICONS.settings} label="Configurações" onPress={() => router.push('/settings')} colors={colors} />
          </View>
        </View>
        {error}
        {balance}
        {trio}
        {agenda}
        {bills}
        {recent}
        {evolution}
      </ScrollView>
      <View style={styles.fab}>
        <PrimaryButton label="Lançar" onPress={onCreateTransaction} styles={styles} colors={colors} />
      </View>
      {form}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------

type Styles = ReturnType<typeof makeStyles>;

function IconButton({
  name,
  label,
  onPress,
  disabled,
  colors,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  colors: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
      })}
    >
      <SymbolView name={name} size={20} tintColor={colors.textSecondary} />
    </Pressable>
  );
}

function PrimaryButton({
  label,
  onPress,
  styles,
  colors,
}: {
  label: string;
  onPress: () => void;
  styles: Styles;
  colors: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.85 }]}
    >
      <SymbolView name={ICONS.add} size={18} tintColor={colors.onPrimary} />
      <AppText variant="bodyStrong" tone="onPrimary">{label}</AppText>
    </Pressable>
  );
}

function Figure({
  label,
  value,
  tone,
  desktop,
  divider,
  styles,
}: {
  label: string;
  value: string;
  tone: 'income' | 'expense' | 'default';
  desktop: boolean;
  divider?: boolean;
  styles: Styles;
}) {
  return (
    <View style={[styles.figure, divider && styles.figureDivider]}>
      <AppText variant="label" tone="secondary">{label}</AppText>
      <AppText variant={desktop ? 'amount' : 'bodyStrong'} tone={tone} numeric>{value}</AppText>
    </View>
  );
}

function Section({
  title,
  action,
  children,
  styles,
}: {
  title: string;
  action?: { label: string; href: Href };
  children: ReactNode;
  styles: Styles;
}) {
  const router = useRouter();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">{title}</AppText>
        {action ? (
          <Pressable accessibilityRole="link" onPress={() => router.push(action.href)} hitSlop={8}>
            <AppText variant="labelStrong" tone="primary">{action.label}</AppText>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Empty({ text, styles }: { text: string; styles: Styles }) {
  return (
    <View style={[styles.list, styles.empty]}>
      <AppText tone="secondary">{text}</AppText>
    </View>
  );
}

function RowIcon({ name, colors }: { name: IconName; colors: Palette }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
      <SymbolView name={name} size={18} tintColor={colors.textSecondary} />
    </View>
  );
}

function TransactionRow({
  transaction,
  first,
  show,
  styles,
  colors,
}: {
  transaction: DashboardTransaction;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  colors: Palette;
}) {
  const sign = transaction.type === 'INCOME' ? '+ ' : transaction.type === 'EXPENSE' ? '− ' : '';
  const tone = transaction.type === 'INCOME' ? 'income' : transaction.type === 'EXPENSE' ? 'expense' : 'default';
  return (
    <View style={[styles.listRow, !first && styles.listRowBorder]}>
      <RowIcon name={transactionIcon(transaction)} colors={colors} />
      <View style={styles.rowText}>
        <View style={styles.row}>
          <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{transaction.title}</AppText>
          {transaction.pending ? (
            <View style={styles.pending}>
              <AppText variant="caption" tone="secondary">pendente</AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="label" tone="secondary" numberOfLines={1}>
          {relativeDay(transaction.timestamp)} · {transaction.detail}
        </AppText>
      </View>
      <AppText variant="bodyStrong" tone={tone} numeric>
        {show(`${sign}${money(transaction.amount, transaction.currency)}`)}
      </AppText>
    </View>
  );
}

function AgendaRow({
  item,
  first,
  show,
  styles,
}: {
  item: ProjectedAgendaItem;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
}) {
  const date = parseDateKey(item.date);
  const sign = item.kind === 'income' ? '+ ' : '− ';
  const tone = item.kind === 'income' ? 'income' : item.kind === 'bill' ? 'debt' : 'default';
  return (
    <View style={[styles.listRow, !first && styles.listRowBorder]}>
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
    </View>
  );
}

function BillRow({
  bill,
  first,
  show,
  styles,
  colors,
  onPress,
}: {
  bill: DashboardBill;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  colors: Palette;
  onPress: () => void;
}) {
  const due = bill.dueDate ? `Vence ${formatShortDate(parseDateKey(bill.dueDate))}` : 'Sem vencimento';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, !first && styles.listRowBorder, pressed && { opacity: 0.7 }]}
    >
      <RowIcon name={ICONS.card} colors={colors} />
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

    trio: {
      flexDirection: 'row',
      marginTop: space.xl,
      marginBottom: space.section,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    trioDesktop: { flex: 3, marginTop: 0, marginBottom: 0, borderTopWidth: 0, borderBottomWidth: 0 },
    figure: { flex: 1, paddingVertical: space.md, gap: 2 },
    figureDivider: { paddingLeft: space.md, borderLeftWidth: 1, borderLeftColor: colors.border },

    section: { marginBottom: space.section },
    sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm + 2 },
    list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 60 },
    listRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    day: { width: 36, alignItems: 'center' },
    pending: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.textSecondary, borderRadius: radius.sm, paddingHorizontal: 6 },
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
