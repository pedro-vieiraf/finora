import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { OpenFinanceCard } from '../services/open-finance-card-bills-api.ts';
import { addConnectedForecasts, buildInvoiceEvolution, getInvoiceEvolutionReference } from './credit-cards.ts';
import type { Transaction } from '../services/transactions-api.ts';
import { describeConnectedBills, describeNextConnectedBill } from './open-finance-card-bills.ts';

const card: OpenFinanceCard = {
  id: 'nubank', bankName: 'Nubank', openBalance: 135, currency: 'BRL', nextDueDate: null,
  nextCycle: '2026-12',
  bills: [{ id: 'novembro', dueDate: '2026-11-26', closingDate: null, total: 100,
    currency: 'BRL', payments: [], entries: [] }],
  forecasts: [{ month: '2027-01', total: 15, currency: 'BRL' }],
};

test('não usa o saldo geral nem a fatura anterior para um mês sem projeção', () => {
  assert.deepEqual(describeNextConnectedBill(card), { month: '2026-12', dueDate: null, forecast: null });
});

test('seleciona somente a previsão do próximo ciclo, deixando os meses seguintes separados', () => {
  const december = { month: '2026-12', total: 55.43, currency: 'BRL' };
  assert.deepEqual(describeNextConnectedBill({
    ...card, nextDueDate: '2026-12-26', forecasts: [...(card.forecasts ?? []), december],
  }), { month: '2026-12', dueDate: '2026-12-26', forecast: december });
});

test('mostra os seis ciclos de dezembro até maio quando novembro não tem fatura manual pendente', () => {
  const today = new Date(2026, 10, 22, 12);
  const connected = { ...card, forecasts: [{ month: '2026-12', total: 55, currency: 'BRL' }] };
  const reference = getInvoiceEvolutionReference([], [connected], today);
  assert.deepEqual(buildInvoiceEvolution([], reference).map(({ key }) => key),
    ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
  assert.equal(getInvoiceEvolutionReference([], [card], today), today);
});

test('agrega previsões BRL ao gráfico no mês correspondente sem mexer nas faturas manuais', () => {
  const points = [{ key: '2026-12', total: 10 }, { key: '2027-01', total: 5 }];
  const otherCard = { ...card, forecasts: [
    { month: '2026-12', total: 2.34, currency: 'BRL' },
    { month: '2026-12', total: 7, currency: 'USD' },
  ] };
  assert.deepEqual(addConnectedForecasts(points, [card, otherCard]), [
    { key: '2026-12', total: 12.34, estimated: 2.34 },
    { key: '2027-01', total: 20, estimated: 15 },
  ]);
  assert.equal(points[0].total, 10);
});

const TODAY = new Date(2026, 11, 6);

function closedCard(payments: OpenFinanceCard['bills'][number]['payments'] = [], bill: object = {}): OpenFinanceCard {
  return { ...card, bills: [{ id: 'dezembro', dueDate: '2026-12-12', closingDate: '2026-12-05', total: 500,
    currency: 'BRL', payments, entries: [], ...bill }] };
}

function unpaid(source: OpenFinanceCard, debits: Transaction[] = [], today = TODAY) {
  return describeConnectedBills([source], debits, today).filter(({ status }) => status === 'closed')
    .map(({ bill, remaining }) => [bill.id, remaining]);
}

const debit = (amount: number, timestamp: string) => ({ amount, timestamp, currency: 'BRL' }) as Transaction;
const payment = (amount: number, date: string) => ({ id: `${date}-${amount}`, date, amount, currency: 'BRL' });

test('mantém a fatura fechada até o vencimento com o que falta pagar', () => {
  assert.deepEqual(unpaid(closedCard()), [['dezembro', 500]]);
  assert.deepEqual(unpaid(closedCard([payment(200.1, '2026-12-06')])), [['dezembro', 299.9]]);
  assert.deepEqual(unpaid(closedCard(), [], new Date(2026, 11, 12, 22)), [['dezembro', 500]]);
  assert.deepEqual(unpaid(closedCard(), [], new Date(2026, 11, 13)), []);
});

test('não confunde o pagamento da fatura anterior com o desta', () => {
  assert.deepEqual(unpaid(closedCard([payment(500, '2026-11-12')])), [['dezembro', 500]]);
  assert.deepEqual(unpaid(closedCard([payment(500, '2026-11-12')], { closingDate: null })), [['dezembro', 500]]);
});

test('reconhece a fatura paga pelo banco ou pelo extrato', () => {
  assert.deepEqual(unpaid(closedCard([payment(500, '2026-12-06')])), []);
  assert.deepEqual(unpaid(closedCard(), [debit(500, '2026-12-06T12:00:00Z')]), []);
  assert.deepEqual(unpaid(closedCard(), [debit(500, '2026-11-12T12:00:00Z')]), [['dezembro', 500]]);
  assert.deepEqual(unpaid(closedCard(), [debit(499, '2026-12-06T12:00:00Z')]), [['dezembro', 500]]);
});

test('ignora fatura que ainda não fechou ou sem valor', () => {
  assert.deepEqual(unpaid(closedCard([], { closingDate: '2026-12-08' })), []);
  assert.deepEqual(unpaid(closedCard([], { total: null })), []);
});

test('informa a situação de cada fatura sem usar o pagamento de um mês no outro', () => {
  const bill = (id: string, month: string, payments: OpenFinanceCard['bills'][number]['payments'] = []) => ({
    id, dueDate: `2026-${month}-12`, closingDate: `2026-${month}-05`, total: 500, currency: 'BRL', payments, entries: [],
  });
  const source = { ...card, bills: [
    bill('dezembro', '12', [payment(500, '2026-11-12')]), bill('novembro', '11'), bill('outubro', '10'),
  ] };
  const statuses = (today: Date, debits: Transaction[] = []) =>
    describeConnectedBills([source], debits, today).map((item) => item.status);

  assert.deepEqual(statuses(TODAY), ['closed', 'paid', 'unconfirmed']);
  assert.deepEqual(statuses(TODAY, [debit(500, '2026-10-12T12:00:00Z')]), ['closed', 'paid', 'paid']);
  assert.deepEqual(statuses(new Date(2026, 11, 4)), ['open', 'paid', 'unconfirmed']);
  assert.deepEqual(statuses(new Date(2026, 11, 13)), ['unconfirmed', 'paid', 'unconfirmed']);
  assert.deepEqual(describeConnectedBills([source], [], TODAY).map(({ payments }) => payments.length), [0, 1, 0]);
});
