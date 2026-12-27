import { useRouter, type Href } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import type { TransactionType } from '@/services/transactions-api';
import { maskMoney } from '@/utils/privacy';

/** Componentes e formatações compartilhados pelas telas do design system. */

export type IconName = SymbolViewProps['name'];

export const icon = (ios: string, material: string) => ({ ios, android: material, web: material }) as IconName;

export const ICONS = {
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
  search: icon('magnifyingglass', 'search'),
  close: icon('xmark', 'close'),
  expand: icon('chevron.down', 'expand_more'),
  collapse: icon('chevron.up', 'expand_less'),
  more: icon('ellipsis', 'more_horiz'),
  refresh: icon('arrow.clockwise', 'refresh'),
};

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

/** Ícone pelo tipo e, nas despesas, pela categoria quando o nome é conhecido. */
export function transactionIcon(type: TransactionType, categoryName: string | null): IconName {
  if (type === 'TRANSFER') return ICONS.transfer;
  if (type === 'INCOME') return ICONS.income;
  return CATEGORY_ICONS.find(([pattern]) => pattern.test(categoryName ?? ''))?.[1] ?? ICONS.expense;
}

const amountFormatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

export function formatAmount(value: number) {
  return amountFormatter.format(value);
}

export function money(value: number, currency = 'BRL') {
  const formatted = amountFormatter.format(Math.abs(value));
  return currency === 'BRL' ? `R$ ${formatted}` : `${currency} ${formatted}`;
}

export function signedMoney(value: number, type: TransactionType, currency = 'BRL') {
  const sign = type === 'INCOME' ? '+ ' : type === 'EXPENSE' ? '− ' : '';
  return `${sign}${money(value, currency)}`;
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatMonthTitle(date: Date) {
  return capitalize(monthYear.format(date));
}

export function parseDateKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** "5 jan", sem ponto da abreviação. */
export function formatShortDate(date: Date) {
  return shortDate.format(date).replace('.', '').replace(' de ', ' ');
}

function dayDifference(date: Date, today = new Date()) {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(today) - startOf(date)) / 86_400_000);
}

export function relativeDay(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const diff = dayDifference(date);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return formatShortDate(date);
}

/** Cabeçalho de dia em listas: "Hoje", "Ontem" ou "17 de dezembro". */
export function dayHeading(date: Date) {
  const diff = dayDifference(date);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return longDate.format(date);
}

export function useMoney() {
  const { hidden } = usePrivacy();
  return (value: string) => maskMoney(value, hidden);
}

export function useFinanceStyles() {
  const { colors } = useAppTheme();
  return useMemo(() => makeStyles(colors), [colors]);
}

// ---------------------------------------------------------------------------

export function IconButton({
  name,
  label,
  onPress,
  disabled,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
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

export function PrimaryButton({
  label,
  onPress,
  iconName = ICONS.add,
  disabled,
}: {
  label: string;
  onPress: () => void;
  iconName?: IconName;
  disabled?: boolean;
}) {
  const styles = useFinanceStyles();
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.85 }, disabled && { opacity: 0.6 }]}
    >
      <SymbolView name={iconName} size={18} tintColor={colors.onPrimary} />
      <AppText variant="bodyStrong" tone="onPrimary">{label}</AppText>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, iconName, disabled }: { label: string; onPress: () => void; iconName?: IconName; disabled?: boolean }) {
  const styles = useFinanceStyles();
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.secondaryButton, (pressed || disabled) && { opacity: 0.6 }]}
    >
      {iconName ? <SymbolView name={iconName} size={16} tintColor={colors.text} /> : null}
      <AppText variant="labelStrong">{label}</AppText>
    </Pressable>
  );
}

/** Botão flutuante de ação principal no mobile. */
export function FloatingAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View style={{ position: 'absolute', right: layout.mobilePadding, bottom: space.xl }}>
      <PrimaryButton label={label} onPress={onPress} />
    </View>
  );
}

export function MonthSwitcher({
  month,
  onChange,
  canGoForward,
  large,
}: {
  month: Date;
  onChange: (offset: number) => void;
  canGoForward: boolean;
  large?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      <IconButton name={ICONS.previous} label="Mês anterior" onPress={() => onChange(-1)} />
      <AppText variant={large ? 'title' : 'bodyStrong'} accessibilityRole="header">
        {formatMonthTitle(month)}
      </AppText>
      <IconButton name={ICONS.next} label="Próximo mês" onPress={() => onChange(1)} disabled={!canGoForward} />
    </View>
  );
}

type FigureTone = 'income' | 'expense' | 'default';

/** Receitas, despesas e resultado lado a lado, separados por linhas finas. */
export function MonthFigures({
  figures,
  large,
  framed = true,
  style,
}: {
  figures: { label: string; value: string; tone: FigureTone; onPress?: () => void }[];
  large?: boolean;
  framed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useFinanceStyles();
  return (
    <View style={[styles.figures, framed && styles.figuresFramed, style]}>
      {figures.map((figure, index) => {
        const frame = [styles.figure, index > 0 && styles.figureDivider];
        const content = (
          <>
            <AppText variant="label" tone="secondary">{figure.label}</AppText>
            <AppText variant={large ? 'amount' : 'bodyStrong'} tone={figure.tone} numeric>{figure.value}</AppText>
          </>
        );
        if (!figure.onPress) return <View key={figure.label} style={frame}>{content}</View>;
        return (
          <Pressable
            key={figure.label}
            accessibilityRole="button"
            accessibilityLabel={`${figure.label}, ${figure.value}`}
            onPress={figure.onPress}
            style={({ pressed }) => [frame, pressed && { opacity: 0.7 }]}
          >
            {content}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Section({
  title,
  action,
  aside,
  children,
}: {
  title: string;
  action?: { label: string; href?: Href; onPress?: () => void };
  aside?: ReactNode;
  children: ReactNode;
}) {
  const styles = useFinanceStyles();
  const router = useRouter();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="heading" accessibilityRole="header">{title}</AppText>
        {action ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => (action.onPress ? action.onPress() : action.href && router.push(action.href))}
            hitSlop={8}
          >
            <AppText variant="labelStrong" tone="primary">{action.label}</AppText>
          </Pressable>
        ) : aside}
      </View>
      {children}
    </View>
  );
}

export function ListSurface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useFinanceStyles();
  return <View style={[styles.list, style]}>{children}</View>;
}

export function EmptyState({ title, text, action }: { title?: string; text: string; action?: ReactNode }) {
  const styles = useFinanceStyles();
  return (
    <View style={[styles.list, styles.empty]}>
      {title ? <AppText variant="bodyStrong">{title}</AppText> : null}
      <AppText tone="secondary">{text}</AppText>
      {action}
    </View>
  );
}

export function RowIcon({ name }: { name: IconName }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
      <SymbolView name={name} size={18} tintColor={colors.textSecondary} />
    </View>
  );
}

export function Tag({ label, dashed }: { label: string; dashed?: boolean }) {
  const styles = useFinanceStyles();
  return (
    <View style={[styles.tag, dashed && styles.tagDashed]}>
      <AppText variant="caption" tone="secondary" numberOfLines={1}>{label}</AppText>
    </View>
  );
}

/** Linha de movimentação: ícone, descrição, detalhe e valor com sinal. */
export function TransactionRow({
  title,
  detail,
  amount,
  currency,
  type,
  iconName,
  tags,
  detailTag,
  first,
  onPress,
  accessory,
  direction,
}: {
  title: string;
  detail: string;
  amount: number;
  currency: string;
  type: TransactionType;
  iconName: IconName;
  tags?: { label: string; dashed?: boolean }[];
  /** Etiqueta na linha de detalhe, para não disputar espaço com o título. */
  detailTag?: string;
  first: boolean;
  onPress?: () => void;
  accessory?: ReactNode;
  /** Transferência vista de uma conta: entrou nela ou saiu dela. Só muda o sinal. */
  direction?: 'in' | 'out';
}) {
  const styles = useFinanceStyles();
  const show = useMoney();
  const tone = type === 'INCOME' ? 'income' : type === 'EXPENSE' ? 'expense' : 'default';
  const transferSign = type === 'TRANSFER' && direction ? (direction === 'in' ? '+ ' : '− ') : '';
  const amountText = show(transferSign + signedMoney(amount, type, currency));
  const content = (
    <>
      <RowIcon name={iconName} />
      <View style={styles.rowText}>
        <View style={styles.inline}>
          <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{title}</AppText>
          {tags?.map((tag) => <Tag key={tag.label} {...tag} />)}
        </View>
        <View style={styles.inline}>
          {detailTag ? <View style={styles.shrink}><Tag label={detailTag} /></View> : null}
          <AppText variant="label" tone="secondary" numberOfLines={1} style={styles.shrink}>{detail}</AppText>
        </View>
      </View>
      <AppText variant="bodyStrong" tone={tone} numeric>{amountText}</AppText>
      {accessory}
    </>
  );
  if (!onPress) return <View style={[styles.listRow, !first && styles.listRowBorder]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${amountText}`}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, !first && styles.listRowBorder, pressed && { opacity: 0.7 }]}
    >
      {content}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: layout.touchTarget,
      paddingHorizontal: space.lg + 2,
      borderRadius: radius.lg,
      backgroundColor: colors.primary,
    },
    secondaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 40,
      paddingHorizontal: space.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    figures: { flexDirection: 'row' },
    figuresFramed: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
    figure: { flex: 1, paddingVertical: space.md, gap: 2 },
    figureDivider: { paddingLeft: space.md, borderLeftWidth: 1, borderLeftColor: colors.border },
    section: { marginBottom: space.section },
    sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm + 2, gap: space.md },
    list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 60 },
    listRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    tag: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 6 },
    tagDashed: { borderStyle: 'dashed', borderColor: colors.textSecondary },
    empty: { padding: space.lg, gap: space.xs },
  });
}
