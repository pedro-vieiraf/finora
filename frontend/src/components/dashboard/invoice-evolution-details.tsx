import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { radius, space } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { formatDescriptionForDisplay } from '@/utils/display-text';
import {
  getCreditCardInvoice,
  type CreditCardInvoiceDetails,
} from '@/services/credit-card-invoices-api';
import type { OpenFinanceCard } from '@/services/open-finance-card-bills-api';
import type { OutstandingInvoiceEntry } from '@/utils/credit-cards';
import { maskMoney } from '@/utils/privacy';

const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function money(amount: number, currency = 'BRL') {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(amount);
}

type Props = {
  month: string;
  total: number;
  entries: readonly OutstandingInvoiceEntry[];
  connectedCards: readonly OpenFinanceCard[];
};

export function InvoiceEvolutionDetails({ month, total, entries, connectedCards }: Props) {
  const { hidden } = usePrivacy();
  const { colors } = useAppTheme();
  const invoices = entries.filter(({ invoice }) => invoice.dueDate.startsWith(month));
  const forecasts = connectedCards.flatMap((card) =>
    (card.forecasts ?? [])
      .filter((forecast) => forecast.month === month && forecast.currency === 'BRL')
      .map((forecast) => ({ card, forecast })),
  );

  return (
    <View style={[styles.panel, { borderColor: colors.border }]}>
      <View style={styles.row}>
        <AppText variant="bodyStrong" accessibilityRole="header" style={styles.label}>
          {capitalize(monthFormatter.format(new Date(`${month}-01T00:00:00Z`)))}
        </AppText>
        <AppText variant="bodyStrong" numeric>{maskMoney(money(total), hidden)}</AppText>
      </View>
      {invoices.length === 0 && forecasts.length === 0 ? (
        <AppText tone="secondary">Nenhuma fatura ou previsão para este mês.</AppText>
      ) : null}

      {invoices.map(({ card, invoice }) => (
        <View key={invoice.id} style={[styles.group, { borderColor: colors.border }]}>
          <View style={styles.row}>
            <AppText variant="bodyMedium" style={styles.label}>{card.name}, em aberto</AppText>
            <AppText variant="bodyMedium" numeric>{maskMoney(money(invoice.remainingAmount, invoice.currency), hidden)}</AppText>
          </View>
          {invoice.paidAmount > 0 ? (
            <AppText variant="label" tone="secondary">
              Pagamentos desta fatura: {maskMoney(money(invoice.paidAmount, invoice.currency), hidden)}
            </AppText>
          ) : null}
          <ManualInvoicePurchases cardId={card.id} invoiceId={invoice.id} hidden={hidden} />
        </View>
      ))}

      {forecasts.map(({ card, forecast }) => (
        <View key={card.id} style={[styles.group, { borderColor: colors.border }]}>
          <View style={styles.row}>
            <AppText variant="bodyMedium" style={styles.label}>
              {card.bankName}, {forecast.estimated ? 'estimativa' : 'previsão'}
            </AppText>
            <AppText variant="bodyMedium" numeric>{maskMoney(money(forecast.total), hidden)}</AppText>
          </View>
          {forecast.entries?.length ? forecast.entries.map((entry) => (
            <View key={entry.id} style={styles.row}>
              <AppText variant="label" tone="secondary" style={styles.label}>
                {formatDescriptionForDisplay(entry.description) || (entry.direction === 'CREDIT' ? 'Crédito' : 'Compra')}
                {entry.totalInstallments && entry.totalInstallments > 1 && entry.installmentNumber
                  ? ` ${entry.installmentNumber}/${entry.totalInstallments}` : ''}
              </AppText>
              {entry.amount !== null ? (
                <AppText variant="label" numeric>{maskMoney(money(entry.amount), hidden)}</AppText>
              ) : null}
            </View>
          )) : (
            <AppText variant="label" tone="secondary">Detalhes dos lançamentos indisponíveis.</AppText>
          )}
        </View>
      ))}
    </View>
  );
}

function ManualInvoicePurchases({ cardId, invoiceId, hidden }: {
  cardId: string;
  invoiceId: string;
  hidden: boolean;
}) {
  const [result, setResult] = useState<CreditCardInvoiceDetails | 'error' | null>(null);

  useEffect(() => {
    let active = true;
    void getCreditCardInvoice(cardId, invoiceId).then(
      (details) => { if (active) setResult(details); },
      () => { if (active) setResult('error'); },
    );
    return () => { active = false; };
  }, [cardId, invoiceId]);

  if (result === null) return <AppText variant="label" tone="secondary">Carregando compras</AppText>;
  if (result === 'error') return <AppText variant="label" tone="secondary">Não foi possível carregar as compras.</AppText>;

  const rows = result.purchases.flatMap((purchase) =>
    purchase.installments.filter((part) => part.invoiceId === invoiceId)
      .map((part) => (
        <View key={part.id} style={styles.row}>
          <AppText variant="label" tone="secondary" style={styles.label}>
            {formatDescriptionForDisplay(purchase.description)}
            {purchase.installmentCount > 1 ? ` ${part.number}/${purchase.installmentCount}` : ''}
          </AppText>
          <AppText variant="label" numeric>{maskMoney(money(part.amount, purchase.currency), hidden)}</AppText>
        </View>
      )),
  );

  return rows.length ? rows : <AppText variant="label" tone="secondary">Nenhuma compra disponível.</AppText>;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = StyleSheet.create({
  panel: { marginTop: space.lg, paddingTop: space.lg, borderTopWidth: 1, gap: space.md },
  group: { borderTopWidth: 1, paddingTop: space.md, gap: space.sm, borderRadius: radius.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.md },
  label: { flexShrink: 1, minWidth: 0 },
});
