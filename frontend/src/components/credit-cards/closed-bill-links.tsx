import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { formatShortDate, ICONS, ListSurface, money, parseDateKey, useMoney } from '@/components/ui/finance';
import { space, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { toDateKey } from '@/utils/credit-cards';
import { CONNECTED_BILL_STATUS_LABELS, connectedBillHref, type ConnectedBill } from '@/utils/open-finance-card-bills';

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

/** Faturas que fecharam no mês; cada linha abre a própria fatura. */
export function ClosedBillLinks({ bills, month }: { bills: readonly ConnectedBill[]; month: Date }) {
  const router = useRouter();
  const show = useMoney();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const monthKey = toDateKey(month).slice(0, 7);
  // Sem a data de fechamento do banco, vale o mês do vencimento.
  const closed = bills.filter(({ bill, status }) =>
    status !== 'open' && (bill.closingDate ?? bill.dueDate).startsWith(monthKey));

  if (closed.length === 0) return null;

  return (
    <ListSurface style={styles.list}>
      {closed.map(({ card, bill, status }, index) => {
        const title = `Fatura ${bill.closingDate ? 'fechada em' : 'de'} ${monthName.format(month)}`;
        const detail = `${card.bankName} · ${status === 'closed'
          ? `vence ${formatShortDate(parseDateKey(bill.dueDate))}` : CONNECTED_BILL_STATUS_LABELS[status]}`;
        const total = bill.total === null ? '' : show(money(bill.total, bill.currency ?? card.currency ?? 'BRL'));
        return (
          <Pressable
            key={bill.id}
            accessibilityRole="link"
            accessibilityLabel={[title, detail, total].filter(Boolean).join(', ')}
            onPress={() => router.push(connectedBillHref(card.id, bill.id))}
            style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, pressed && styles.pressed]}
          >
            <View style={styles.text}>
              <AppText variant="bodyMedium">{title}</AppText>
              <AppText variant="label" tone="secondary">{detail}</AppText>
            </View>
            <AppText variant="bodyStrong" numeric>{total}</AppText>
            <SymbolView name={ICONS.next} size={18} tintColor={colors.textSecondary} />
          </Pressable>
        );
      })}
    </ListSurface>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    list: { marginTop: space.lg },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingVertical: space.md, paddingLeft: space.lg, paddingRight: space.md },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    text: { flex: 1, minWidth: 0, gap: 1 },
    pressed: { opacity: 0.7 },
  });
}
