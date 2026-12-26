import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAgenda, projectAgendaBalance } from './dashboard-agenda.ts';

const today = new Date(2026, 11, 20);

const recurrence = (id: string, nextOccurrence: string, extra: object = {}) => ({
  id,
  amount: 100,
  currency: 'BRL',
  type: 'EXPENSE' as const,
  description: id,
  accountId: 'a1',
  categoryId: null,
  frequency: 'MONTHLY' as const,
  startDate: '2026-01-01',
  nextOccurrence,
  status: 'ACTIVE' as const,
  ...extra,
});

test('buildAgenda junta fixos, assinaturas e faturas dos próximos 30 dias em ordem', () => {
  const items = buildAgenda(
    {
      recurrences: [
        recurrence('Aluguel', '2027-01-05'),
        recurrence('Salário', '2027-01-01', { type: 'INCOME', amount: 7800 }),
        recurrence('IPTU', '2027-03-01'),
        recurrence('Antigo', '2027-01-02', { status: 'INACTIVE' }),
      ],
      subscriptions: [
        {
          id: 's1', description: 'Spotify', source: 'CARD', accountLabel: 'Nubank', currency: 'BRL',
          amount: 21.9, lastChargeDate: '2026-12-08', nextChargeDate: '2027-01-08', lastChargeId: null, sourceAvailable: true,
        },
      ],
      invoices: [
        {
          card: {
            id: 'k1', name: 'Visa', issuer: 'Banrisul', creditLimit: 8000, availableLimit: 5000,
            closingDay: 25, dueDay: 5, status: 'ACTIVE', currency: 'BRL',
          },
          invoice: {
            id: 'i1', cardId: 'k1', cycleStart: '2026-11-26', cycleEnd: '2026-12-25', closingDate: '2026-12-25',
            dueDate: '2027-01-05', totalAmount: 2769.6, paidAmount: 0, remainingAmount: 2769.6, status: 'OPEN', currency: 'BRL',
          },
        },
      ],
      closedBills: [],
      connectedCards: [
        {
          id: 'of1', bankName: 'Nubank', openBalance: 1000, currency: 'BRL', nextDueDate: '2027-01-12', nextCycle: '2027-01',
          bills: [], forecasts: [{ month: '2027-01', total: 1432.8, currency: 'BRL', estimated: true }],
        },
      ],
    },
    today,
  );

  assert.deepEqual(
    items.map((item) => [item.date, item.title, item.kind, item.amount]),
    [
      ['2027-01-01', 'Salário', 'income', 7800],
      ['2027-01-05', 'Fatura Visa', 'bill', 2769.6],
      ['2027-01-05', 'Aluguel', 'expense', 100],
      ['2027-01-08', 'Spotify', 'expense', 21.9],
      ['2027-01-12', 'Fatura Nubank', 'bill', 1432.8],
    ],
  );
  assert.equal(items[4].estimated, true);
});

test('buildAgenda ignora itens vencidos', () => {
  const items = buildAgenda(
    { recurrences: [recurrence('Ontem', '2026-12-19')], subscriptions: [], invoices: [], connectedCards: [], closedBills: [] },
    today,
  );
  assert.equal(items.length, 0);
});

test('projectAgendaBalance aplica só o que mexe no caixa das contas correntes', () => {
  const base = { currency: 'BRL', estimated: false, detail: '', title: '' };
  const projected = projectAgendaBalance(
    [
      { ...base, id: '1', date: '2027-01-01', amount: 7800, kind: 'income', accountId: 'cc', affectsCash: true },
      { ...base, id: '2', date: '2027-01-05', amount: 2769.6, kind: 'bill', accountId: null, affectsCash: true },
      { ...base, id: '3', date: '2027-01-06', amount: 50, kind: 'expense', accountId: 'poupanca', affectsCash: true },
      { ...base, id: '4', date: '2027-01-08', amount: 21.9, kind: 'expense', accountId: null, affectsCash: false },
      { ...base, id: '5', date: '2027-01-12', amount: 0.1, kind: 'expense', accountId: 'cc', affectsCash: true },
    ],
    6113.72,
    new Set(['cc']),
  );
  assert.deepEqual(projected.map((item) => item.balanceAfter), [13913.72, 11144.12, null, null, 11144.02]);
});

test('buildAgenda inclui a fatura fechada e não a soma de novo no próximo ciclo', () => {
  const bill = { id: 'dez', dueDate: '2026-12-28', closingDate: '2026-12-18', total: 500, currency: 'BRL', payments: [], entries: [] };
  const card = {
    id: 'of1', bankName: 'Nubank', openBalance: 620, currency: 'BRL', nextDueDate: '2027-01-19', nextCycle: '2027-01',
    bills: [bill], forecasts: [],
  };
  const items = buildAgenda(
    { recurrences: [], subscriptions: [], invoices: [], connectedCards: [card], closedBills: [{ card, bill, remaining: 500 }] },
    today,
  );
  const projected = projectAgendaBalance(items, 1000, new Set());
  assert.deepEqual(projected.map((item) => [item.date, item.detail, item.amount, item.balanceAfter]),
    [['2026-12-28', 'Fechada', 500, 500]]);
});
