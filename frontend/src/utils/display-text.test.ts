import assert from 'node:assert/strict';
import test from 'node:test';

import { formatDescriptionForDisplay } from './display-text.ts';

test('formatDescriptionForDisplay converte descrições em caixa alta', () => {
  assert.equal(formatDescriptionForDisplay('SUPERMERCADO ZAFFARI'), 'Supermercado Zaffari');
  assert.equal(formatDescriptionForDisplay('PIX ENVIADO - RESTAURANTE SABOR'), 'Pix Enviado - Restaurante Sabor');
  assert.equal(formatDescriptionForDisplay('SALARIO DA EMPRESA LTDA'), 'Salario da Empresa Ltda');
  assert.equal(formatDescriptionForDisplay('UBER *TRIP'), 'Uber *Trip');
  assert.equal(formatDescriptionForDisplay('PAGAMENTO IPVA  2027'), 'Pagamento IPVA 2027');
});

test('formatDescriptionForDisplay preserva textos já escritos pela pessoa', () => {
  assert.equal(formatDescriptionForDisplay('Netflix'), 'Netflix');
  assert.equal(formatDescriptionForDisplay('iFood'), 'iFood');
  assert.equal(formatDescriptionForDisplay('2027'), '2027');
  assert.equal(formatDescriptionForDisplay(null), '');
});
