import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import {
  capitalize,
  EmptyState,
  formatAmount,
  ICONS,
  IconButton,
  ListSurface,
  money,
  MonthFigures,
  SecondaryButton,
  Section,
  Tag,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useCreditCardPurchaseDetails } from '@/hooks/use-credit-card-purchase-details';
import {
  formatDateKey,
  formatInstallmentCount,
  formatInstallmentPosition,
  formatTimestamp,
} from '@/utils/credit-cards';
import { maskMoney } from '@/utils/privacy';

function pickParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Compra no cartão: valor, parcelas com a fatura de cada uma e o cancelamento. */
export function PurchaseDetailsMobileView() {
  const router = useRouter();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const params = useLocalSearchParams<{ id?: string | string[]; purchaseId?: string | string[] }>();
  const cardId = pickParam(params.id);
  const purchaseId = pickParam(params.purchaseId);

  const {
    card,
    purchase,
    installments,
    invoicesById,
    cardsLoading,
    cardsError,
    loading,
    error,
    hasLoadedOnce,
    refreshing,
    refresh,
    cancelling,
    cancelError,
    cancelPurchase,
    clearCancelError,
  } = useCreditCardPurchaseDetails(cardId, purchaseId);

  const [confirmOpen, setConfirmOpen] = useState(false);

  const goBack = () => {
    if (cardId) router.push({ pathname: '/credit-cards/[id]', params: { id: cardId } });
    else router.replace('/credit-cards');
  };

  const topBar = (
    <View style={styles.top}>
      <IconButton name={ICONS.previous} label="Voltar para o cartão" onPress={goBack} />
      <View style={styles.topActions}>
        <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        <IconButton name={ICONS.refresh} label="Atualizar compra" onPress={() => void refresh()} disabled={refreshing} />
      </View>
    </View>
  );

  if (!card || !purchase) {
    const initialLoading = (!purchase && (cardsLoading || loading)) || (!hasLoadedOnce && !error);
    const missingCard = !card && !cardsLoading;
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.content}>
          {topBar}
          {initialLoading ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <AppText tone="secondary">Carregando compra</AppText>
            </View>
          ) : (
            <EmptyState
              title={error ? 'Não foi possível carregar a compra' : missingCard ? 'Cartão não encontrado' : 'Compra não encontrada'}
              text={error ?? (missingCard ? cardsError ?? 'Ele pode ter sido excluído.' : 'Ela pode ter sido removida.')}
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const cancelled = purchase.status === 'CANCELLED';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        {topBar}

        <View style={styles.inline}>
          <AppText variant="title" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>{purchase.description}</AppText>
          {cancelled ? <Tag label="cancelada" dashed /> : null}
        </View>
        <AppText tone="secondary" style={styles.subtitle}>{card.name}, {card.issuer}</AppText>

        {error ? (
          <InlineFeedback
            variant="error"
            title="Não foi possível atualizar a compra"
            message={`${error} Os dados já carregados continuam aqui.`}
            style={styles.feedback}
          />
        ) : null}
        {cardsError ? <InlineFeedback variant="warning" title="Cartão desatualizado" message={cardsError} style={styles.feedback} /> : null}

        <View style={styles.hero}>
          <AppText tone="secondary">Valor da compra</AppText>
          <View style={styles.balanceRow}>
            {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
            <AppText
              variant="display"
              tone={cancelled ? 'secondary' : 'default'}
              numeric
              style={cancelled && styles.strike}
              accessibilityLabel={`Valor da compra ${money(purchase.totalAmount)}`}
            >
              {hidden ? show('') : formatAmount(purchase.totalAmount)}
            </AppText>
          </View>
        </View>

        <MonthFigures
          style={styles.figures}
          figures={[
            { label: 'Comprada em', value: formatDateKey(purchase.purchaseDate), tone: 'default' },
            { label: 'Pagamento', value: capitalize(formatInstallmentCount(purchase.installmentCount)), tone: 'default' },
          ]}
        />
        <AppText variant="label" tone="secondary" style={styles.note}>
          {cancelled
            ? 'Compra cancelada. O registro continua no histórico.'
            : 'Ocupa o limite e entra nas faturas. O saldo da conta só muda quando a fatura é paga.'}
        </AppText>

        <Section title="Parcelas" aside={<AppText variant="label" tone="secondary" numeric>{installments.length}</AppText>}>
          {loading && installments.length === 0 ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : installments.length === 0 ? (
            <EmptyState text="Nenhuma parcela disponível para esta compra." />
          ) : (
            <ListSurface>
              {installments.map((installment, index) => {
                const invoice = invoicesById.get(installment.invoiceId);
                return (
                  <Pressable
                    key={installment.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver fatura da parcela ${installment.number}`}
                    onPress={() =>
                      cardId &&
                      router.push({
                        pathname: '/credit-cards/[id]/invoices/[invoiceId]',
                        params: { id: cardId, invoiceId: installment.invoiceId },
                      })
                    }
                    style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, pressed && styles.pressed]}
                  >
                    <View style={styles.rowText}>
                      <AppText variant="bodyMedium">
                        {formatInstallmentPosition(installment.number, purchase.installmentCount)}
                      </AppText>
                      <AppText variant="label" tone="secondary" numberOfLines={1}>
                        {invoice
                          ? `Fatura que vence em ${formatDateKey(invoice.dueDate)}`
                          : 'Ver fatura'}
                      </AppText>
                    </View>
                    <AppText variant="bodyStrong" tone={cancelled ? 'secondary' : 'default'} numeric style={cancelled && styles.strike}>
                      {show(money(installment.amount))}
                    </AppText>
                    <SymbolView name={ICONS.next} size={16} tintColor={colors.textSecondary} />
                  </Pressable>
                );
              })}
            </ListSurface>
          )}
        </Section>

        {cancelled ? null : (
          <Section title="Cancelar compra">
            <AppText tone="secondary" style={styles.cancelText}>
              Tira as parcelas das faturas e libera o limite. Só funciona enquanto todas as faturas da compra estiverem abertas e sem
              pagamento. A compra continua no histórico como cancelada.
            </AppText>
            <SecondaryButton
              label="Cancelar compra"
              iconName={ICONS.close}
              onPress={() => {
                clearCancelError();
                setConfirmOpen(true);
              }}
              disabled={cancelling}
            />
          </Section>
        )}

        <AppText variant="label" tone="secondary">Registrada em {formatTimestamp(purchase.createdAt)}.</AppText>
      </ScrollView>

      <ConfirmDialog
        visible={confirmOpen}
        title="Cancelar compra?"
        message={`"${purchase.description}" de ${show(money(purchase.totalAmount))} sai das faturas e libera o limite. O registro continua no histórico.`}
        confirmLabel="Cancelar compra"
        cancelLabel="Manter compra"
        tone="danger"
        loading={cancelling}
        error={cancelError}
        onConfirm={() =>
          void cancelPurchase().then((done) => {
            if (done) setConfirmOpen(false);
          })
        }
        onCancel={() => {
          if (cancelling) return;
          setConfirmOpen(false);
          clearCancelError();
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
      marginHorizontal: -space.sm,
      marginBottom: space.md,
    },
    topActions: { flexDirection: 'row', alignItems: 'center' },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    subtitle: { marginTop: space.xs },
    feedback: { marginTop: space.lg },
    hero: { marginTop: space.xl, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    strike: { textDecorationLine: 'line-through' },
    figures: { marginTop: space.lg },
    note: { marginTop: space.sm, marginBottom: space.xxl },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.lg },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    pressed: { opacity: 0.7 },
    cancelText: { marginBottom: space.md },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  });
}
