import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { OpenFinanceCard } from '../services/open-finance-card-bills-api.ts';
import type { Transaction } from '../services/transactions-api.ts';
import { findBillPaymentDebits, findBillPaymentIds, groupEntriesByDay, toCardTransactions, toSpendingTransactions } from './card-spending.ts';

const categories = [
  { id: 'fatura', name: 'pagamento de fatura' },
  { id: 'casa', name: 'Moradia' },
];

function debit(id: string, overrides: Partial<Transaction> = {}): Transaction {
  return {
    id, accountId: 'banco', destinationAccountId: null, categoryId: null,
    amount: 500, currency: 'BRL', description: 'PAGAMENTO DE FATURA',
    timestamp: '2026-12-06T12:00:00Z', source: 'OPEN_FINANCE', type: 'EXPENSE',
    recurrenceId: null, occurrenceDate: null, ...overrides,
  };
}

function card(overrides: Partial<OpenFinanceCard> = {}): OpenFinanceCard {
  return {
    id: 'cartao', bankName: 'Banco', openBalance: null, currency: 'BRL', nextDueDate: null,
    bills: [{
      id: 'fatura', dueDate: '2026-12-05', closingDate: null, total: 500, currency: 'BRL', entries: [],
      payments: [{ id: 'pagamento', date: '2026-12-05', amount: 500, currency: 'BRL' }],
    }],
    expenses: [
      { id: 'compra', date: '2026-12-03T12:00:00Z', description: 'Loja', amount: 100, currency: 'BRL' },
      { id: 'estorno', date: '2026-12-04T12:00:00Z', description: 'Loja', amount: -30, currency: 'BRL' },
    ],
    ...overrides,
  };
}

const ids = (transactions: Transaction[], cards = [card()]) =>
  [...findBillPaymentIds(transactions, cards, categories)];

test('reconhece o pagamento da fatura por valor, data e descrição', () => {
  assert.deepEqual(ids([debit('pagamento')]), ['pagamento']);
  assert.deepEqual(ids([debit('pagamento', { description: 'Déb. Aut. Cartão de Crédito' })]), ['pagamento']);
});

test('mantém como despesa o que não é claramente o pagamento', () => {
  assert.deepEqual(ids([
    debit('aluguel', { description: 'Pix aluguel' }),
    debit('outro-valor', { amount: 499.99 }),
    debit('outra-data', { timestamp: '2026-12-12T12:00:00Z' }),
    debit('compra-debito', { description: 'COMPRA CARTAO MERCADO' }),
    debit('manual', { source: 'MANUAL' }),
    debit('transferencia', { type: 'TRANSFER' }),
  ]), []);
  assert.deepEqual(ids([debit('a'), debit('b')]), [], 'dois candidatos são ambíguos');
  assert.deepEqual(ids([debit('sem-cartao')], []), []);
});

test('a categoria escolhida pela pessoa prevalece sobre o reconhecimento', () => {
  assert.deepEqual(ids([debit('marcado', { description: 'Pix', amount: 1, categoryId: 'fatura' })], []), ['marcado']);
  assert.deepEqual(ids([debit('despesa', { categoryId: 'casa' })]), []);
  assert.deepEqual(ids([debit('manual', { source: 'MANUAL', categoryId: 'fatura' })]), []);
});

test('soma compras, desconta estornos e não conta o pagamento de novo', () => {
  const transactions = [debit('pagamento'), debit('mercado', { amount: 50, description: 'Mercado' })];
  const spending = toSpendingTransactions(transactions, [card()], new Set(['pagamento']));
  assert.deepEqual(spending.map(({ amount }) => amount), [50, 100, -30]);
  assert.ok(spending.every(({ type }) => type === 'EXPENSE'));
  assert.equal(transactions.length, 2);
});

test('aceita a resposta de uma API anterior sem despesas do cartão', () => {
  assert.deepEqual(toSpendingTransactions([debit('x')], [card({ expenses: undefined })], new Set()).length, 1);
});

test('lista débitos marcados como fatura ou descritos assim, sem os categorizados de outra forma', () => {
  const debits = findBillPaymentDebits([
    debit('descrito'),
    debit('marcado', { categoryId: 'fatura', description: 'PIX ENVIADO' }),
    debit('outra-categoria', { categoryId: 'casa' }),
    debit('mercado', { description: 'MERCADO' }),
  ], categories);
  assert.deepEqual(debits.map(({ id }) => id), ['descrito', 'marcado']);
});

test('compra datada à meia-noite UTC fica no dia informado pelo banco, em qualquer fuso', () => {
  const expense = (date: string) => ({ id: date, date, description: 'Loja', amount: 10, currency: 'BRL' });
  const listed = toCardTransactions([card({
    expenses: [expense('2026-12-01T00:00:00Z'), expense('2026-12-01T00:00:00.000Z'), expense('2026-12-01T02:30:00Z')],
  })]);
  assert.deepEqual(listed.map(({ timestamp }) => timestamp),
    ['2026-12-01T12:00:00Z', '2026-12-01T12:00:00Z', '2026-12-01T02:30:00Z']);
});

test('lista as mesmas compras e estornos do total, com cartão e parcela', () => {
  const source = card({
    purchases: [{
      id: 'compra', date: '2026-11-03T12:00:00Z', description: 'Loja', direction: 'DEBIT', amount: 100, currency: 'BRL',
      installmentNumber: 2, totalInstallments: 6, subscriptionEligible: false,
    }],
  });
  const listed = toCardTransactions([source]);
  assert.deepEqual(listed, toSpendingTransactions([], [source], new Set()));
  assert.deepEqual(listed.map(({ timestamp, card: details }) => [timestamp.slice(0, 7), details?.name, details?.installment]),
    [['2026-12', 'Banco', 'parcela 2/6'], ['2026-12', 'Banco', null]]);
  assert.equal(listed[0].card?.canTrack, false);
});

test('agrupa os lançamentos da fatura por dia, com os sem data no fim', () => {
  const entry = (id: string, date: string | null) => ({ id, date }) as Parameters<typeof groupEntriesByDay>[0][number];
  const groups = groupEntriesByDay([
    entry('a', '2026-12-01T00:00:00Z'), entry('b', null), entry('c', '2026-12-03T15:00:00Z'), entry('d', '2026-12-01T15:00:00Z'),
  ]);
  assert.deepEqual(groups.map(({ date, entries }) => [date, entries.map(({ id }) => id)]),
    [['2026-12-03', ['c']], ['2026-12-01', ['a', 'd']], ['', ['b']]]);
});
