import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreditCardUsageBar } from '@/components/credit-cards/credit-card-usage-bar';
import { MobileCreditCardFormModal } from '@/components/credit-cards/mobile-credit-card-form-modal';
import { OpenFinanceCardItem } from '@/components/credit-cards/open-finance-card-bills';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { ActionSheet } from '@/components/ui/action-sheet';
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
  parseDateKey,
  RowIcon,
  Section,
  Tag,
} from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useCreditCards } from '@/contexts/credit-cards-context';
import { useFeedback } from '@/contexts/feedback-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { useOpenFinanceCardBills } from '@/hooks/use-open-finance-card-bills';
import type { CreditCardInvoice } from '@/services/credit-card-invoices-api';
import {
  deactivateCreditCard as deactivateCreditCardRequest,
  deleteCreditCard as deleteCreditCardRequest,
  reactivateCreditCard as reactivateCreditCardRequest,
  type CreditCard,
} from '@/services/credit-cards-api';
import { getCreditCardErrorMessage } from '@/utils/credit-card-errors';
import {
  findCurrentInvoice,
  findOutstandingInvoice,
  getInvoiceHighlight,
  getUsageRatio,
  isInvoiceOverdue,
  summarizeLimits,
} from '@/utils/credit-cards';
import { maskMoney } from '@/utils/privacy';

type Confirmation = { kind: 'deactivate' | 'reactivate' | 'delete'; card: CreditCard };

const CONFIRMATIONS = {
  deactivate: {
    title: 'Desativar cartão?',
    message: (name: string) => `"${name}" deixa de aceitar compras novas. O histórico e as faturas continuam disponíveis.`,
    confirmLabel: 'Desativar',
    tone: 'warning',
    request: deactivateCreditCardRequest,
    toast: { title: 'Cartão desativado', message: 'O histórico e as faturas continuam disponíveis.' },
  },
  reactivate: {
    title: 'Reativar cartão?',
    message: (name: string) => `"${name}" volta a aceitar compras novas.`,
    confirmLabel: 'Reativar',
    tone: 'primary',
    request: reactivateCreditCardRequest,
    toast: { title: 'Cartão reativado', message: 'O cartão voltou a aceitar compras novas.' },
  },
  delete: {
    title: 'Excluir cartão?',
    message: (name: string) =>
      `"${name}" sai da lista e não pode ser reativado. O histórico e as faturas continuam disponíveis.`,
    confirmLabel: 'Excluir',
    tone: 'danger',
    request: deleteCreditCardRequest,
    toast: { title: 'Cartão excluído', message: 'O histórico e as faturas continuam disponíveis.' },
  },
} as const;

/** Fatura que importa agora: a aberta ou, sem ela, a mais antiga ainda devida. */
function highlightedInvoice(invoices: CreditCardInvoice[]) {
  return findCurrentInvoice(invoices) ?? findOutstandingInvoice(invoices);
}

/** Cartões no celular: limite disponível, cartões manuais e cartões conectados. */
export function CreditCardsMobileView() {
  const router = useRouter();
  const { showToast } = useFeedback();
  const { hidden, toggle } = usePrivacy();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const show = (value: string) => maskMoney(value, hidden);
  const { cards: connectedCards, loading: connectedLoading, error: connectedError } = useOpenFinanceCardBills();
  const { cards, invoicesByCard, loading, error: loadError, invoicesError, refreshCreditCards } = useCreditCards();

  const [refreshing, setRefreshing] = useState(false);
  const [formTarget, setFormTarget] = useState<{ mode: 'create' } | { mode: 'edit'; card: CreditCard } | null>(null);
  const [menuCard, setMenuCard] = useState<CreditCard | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');
  // Uma alteração por vez: evita duplo toque enquanto a API responde.
  const mutationInProgress = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void refreshCreditCards({ silent: true }).catch(() => {
        // O erro fica disponível no estado do contexto.
      });
    }, [refreshCreditCards]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await refreshCreditCards().catch(() => {
      // O erro fica disponível no estado do contexto.
    });
    setRefreshing(false);
  };

  const activeCards = useMemo(() => cards.filter((card) => card.status === 'ACTIVE'), [cards]);
  const orderedCards = useMemo(
    () => [...activeCards, ...cards.filter((card) => card.status === 'INACTIVE')],
    [activeCards, cards],
  );
  const summary = useMemo(() => summarizeLimits(activeCards), [activeCards]);
  const busy = loading || confirming;

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const openCreate = () => {
    if (!busy) setFormTarget({ mode: 'create' });
  };

  const openEdit = (card: CreditCard) => {
    setMenuCard(null);
    if (!busy) setFormTarget({ mode: 'edit', card });
  };

  const askConfirmation = (next: Confirmation) => {
    setMenuCard(null);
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
      await config.request(confirmation.card.id);
      setConfirmation(null);
      await refreshCreditCards().catch(() => {
        // A alteração já foi confirmada pelo backend.
      });
      showToast({ variant: 'success', ...config.toast });
    } catch (cause) {
      setConfirmationError(getCreditCardErrorMessage(cause, confirmation.kind));
    } finally {
      mutationInProgress.current = false;
      setConfirming(false);
    }
  }

  const totalCount = orderedCards.length + connectedCards.length;
  const confirmationConfig = confirmation ? CONFIRMATIONS[confirmation.kind] : null;

  let manualList;
  if (orderedCards.length === 0) {
    manualList = null;
  } else {
    manualList = (
      <Section title="Seus cartões">
        <ListSurface>
          {orderedCards.map((card, index) => (
            <CardRow
              key={card.id}
              card={card}
              invoice={highlightedInvoice(invoicesByCard[card.id] ?? [])}
              invoicesUnavailable={Boolean(invoicesError)}
              first={index === 0}
              show={show}
              styles={styles}
              busy={busy}
              onOpen={() => router.push({ pathname: '/credit-cards/[id]', params: { id: card.id } })}
              onMore={() => setMenuCard(card)}
            />
          ))}
        </ListSurface>
      </Section>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      >
        <View style={styles.top}>
          <IconButton name={ICONS.previous} label="Voltar" onPress={goBack} />
          <IconButton name={hidden ? ICONS.eyeOff : ICONS.eye} label={hidden ? 'Mostrar valores' : 'Ocultar valores'} onPress={toggle} />
        </View>
        <AppText variant="title" accessibilityRole="header" style={styles.title}>Cartões</AppText>

        {loadError ? (
          <InlineFeedback variant="error" title="Não foi possível carregar os cartões" message={loadError} style={styles.feedback} />
        ) : invoicesError ? (
          <InlineFeedback
            variant="warning"
            title="Faturas desatualizadas"
            message={`${invoicesError} Os dados dos cartões continuam disponíveis.`}
            style={styles.feedback}
          />
        ) : null}

        {activeCards.length > 0 ? (
          <View style={styles.hero}>
            <AppText tone="secondary">Limite disponível</AppText>
            <View style={styles.balanceRow}>
              {!hidden ? <AppText variant="amount" tone="secondary" style={styles.currency}>R$</AppText> : null}
              <AppText variant="display" numeric accessibilityLabel={`Limite disponível ${money(summary.availableLimit)}`}>
                {hidden ? show('') : formatAmount(summary.availableLimit)}
              </AppText>
            </View>
            <MonthFigures
              style={styles.figures}
              figures={[
                { label: 'Comprometido', value: show(money(summary.committedLimit)), tone: 'default' },
                { label: 'Limite total', value: show(money(summary.totalLimit)), tone: 'default' },
              ]}
            />
            <AppText variant="label" tone="secondary">
              {activeCards.length} {activeCards.length === 1 ? 'cartão ativo cadastrado' : 'cartões ativos cadastrados'}
              {connectedCards.length > 0 ? '. Cartões do Open Finance ficam fora destes totais.' : ''}
            </AppText>
          </View>
        ) : null}

        {(loading || connectedLoading) && totalCount === 0 ? (
          <View style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <AppText tone="secondary">Carregando cartões</AppText>
          </View>
        ) : totalCount === 0 ? (
          <EmptyState
            title="Nenhum cartão cadastrado"
            text="Use Novo cartão para acompanhar limite, faturas e compras."
          />
        ) : (
          <>
            {manualList}
            {connectedError ? (
              <InlineFeedback variant="warning" message="Não foi possível atualizar os cartões conectados." style={styles.feedback} />
            ) : null}
            {connectedCards.length > 0 ? (
              <Section title="Conectados pelo Open Finance">
                <View style={styles.connected}>
                  {connectedCards.map((card) => <OpenFinanceCardItem key={card.id} card={card} />)}
                </View>
              </Section>
            ) : null}
            <AppText variant="label" tone="secondary">
              Compras no cartão não mexem no saldo da conta. Ele só diminui quando você paga a fatura.
            </AppText>
          </>
        )}
      </ScrollView>

      <FloatingAction label="Novo cartão" onPress={openCreate} />

      <ActionSheet
        title={menuCard?.name ?? null}
        onClose={() => setMenuCard(null)}
        actions={
          !menuCard
            ? []
            : menuCard.status === 'ACTIVE'
              ? [
                  { label: 'Editar', onPress: () => openEdit(menuCard) },
                  { label: 'Desativar', danger: true, onPress: () => askConfirmation({ kind: 'deactivate', card: menuCard }) },
                ]
              : [
                  { label: 'Reativar', onPress: () => askConfirmation({ kind: 'reactivate', card: menuCard }) },
                  { label: 'Excluir', danger: true, onPress: () => askConfirmation({ kind: 'delete', card: menuCard }) },
                ]
        }
      />

      {formTarget ? (
        <MobileCreditCardFormModal
          mode={formTarget.mode}
          card={formTarget.mode === 'edit' ? formTarget.card : null}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        visible={confirmation !== null}
        title={confirmationConfig?.title ?? ''}
        message={confirmation && confirmationConfig ? confirmationConfig.message(confirmation.card.name) : ''}
        confirmLabel={confirmationConfig?.confirmLabel ?? ''}
        tone={confirmationConfig?.tone ?? 'primary'}
        loading={confirming}
        error={confirmationError}
        onConfirm={() => void confirm()}
        onCancel={() => {
          if (!confirming) setConfirmation(null);
        }}
      />
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof makeStyles>;

/** Linha do cartão: fatura em destaque à direita e uso do limite embaixo do nome. */
function CardRow({
  card,
  invoice,
  invoicesUnavailable,
  first,
  show,
  styles,
  busy,
  onOpen,
  onMore,
}: {
  card: CreditCard;
  invoice: CreditCardInvoice | null | undefined;
  invoicesUnavailable: boolean;
  first: boolean;
  show: (value: string) => string;
  styles: Styles;
  busy: boolean;
  onOpen: () => void;
  onMore: () => void;
}) {
  const active = card.status === 'ACTIVE';
  const highlight = invoice ? getInvoiceHighlight(invoice) : null;
  const overdue = invoice ? isInvoiceOverdue(invoice) : false;
  const ratio = getUsageRatio(card);

  return (
    <View style={[styles.row, !first && styles.rowBorder, !active && styles.inactive]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${card.name}. Ver faturas e compras`}
        onPress={onOpen}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
      >
        <RowIcon name={ICONS.card} />
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.rowText}>
              <View style={styles.inline}>
                <AppText variant="bodyMedium" numberOfLines={1} style={styles.shrink}>{card.name}</AppText>
                {!active ? <Tag label="inativo" dashed /> : null}
              </View>
              <AppText variant="label" tone="secondary" numberOfLines={1}>
                {card.issuer}, vence dia {card.dueDay}
              </AppText>
            </View>
            <View style={styles.invoice}>
              {invoice && highlight ? (
                <>
                  <AppText variant="bodyStrong" tone={overdue ? 'expense' : 'debt'} numeric>
                    {show(money(invoice.remainingAmount, invoice.currency))}
                  </AppText>
                  <AppText variant="caption" tone={overdue ? 'expense' : 'secondary'}>
                    {overdue ? 'vencida' : `vence ${formatShortDate(parseDateKey(invoice.dueDate))}`}
                  </AppText>
                </>
              ) : (
                <AppText variant="caption" tone="secondary">
                  {invoicesUnavailable ? 'Fatura indisponível' : 'Sem fatura'}
                </AppText>
              )}
            </View>
          </View>
          <View style={styles.usage}>
            <CreditCardUsageBar ratio={ratio} thickness={4} />
            <AppText variant="caption" tone="secondary" numeric>
              {show(money(card.availableLimit, card.currency))} livres de {show(money(card.creditLimit, card.currency))}
            </AppText>
          </View>
        </View>
      </Pressable>
      <IconButton name={ICONS.more} label={`Ações de ${card.name}`} onPress={onMore} disabled={busy} />
    </View>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: layout.mobilePadding, paddingBottom: 120 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -space.sm },
    title: { marginTop: space.sm },
    feedback: { marginTop: space.lg },
    hero: { marginTop: space.xl, marginBottom: space.section, gap: space.xs },
    balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
    currency: { marginRight: 2 },
    figures: { marginTop: space.sm, marginBottom: space.xs },
    status: { alignItems: 'center', gap: space.md, paddingVertical: space.page },
    connected: { gap: space.md },
    row: { flexDirection: 'row', alignItems: 'center', paddingRight: space.sm },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    rowMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.md,
      paddingLeft: space.lg,
      paddingRight: space.xs,
    },
    rowBody: { flex: 1, minWidth: 0 },
    rowTop: { flexDirection: 'row', gap: space.md },
    rowText: { flex: 1, minWidth: 0, gap: 1 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    shrink: { flexShrink: 1 },
    usage: { marginTop: space.sm, gap: space.xs },
    invoice: { alignItems: 'flex-end' },
    inactive: { opacity: 0.75 },
    pressed: { opacity: 0.7 },
  });
}
