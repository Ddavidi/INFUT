// Testes do valor de cada participante (goleiro isento ou pagando): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPlayerUnitPrice } from './pelada.service';

const base = { price: 27.5, priceMonthly: 82.5 };

test('goleiro isento nao paga', () => {
  const p = { ...base, priceGoalkeeper: 0, goalkeepersExempt: true };
  assert.equal(getPlayerUnitPrice(p, { isGoalkeeper: true, memberType: 'DIARISTA' }), 0);
  assert.equal(getPlayerUnitPrice(p, { isGoalkeeper: true, memberType: 'MENSALISTA' }), 0);
});

test('goleiro que paga, sem valor proprio, paga como avulso ou mensalista', () => {
  const p = { ...base, priceGoalkeeper: null, goalkeepersExempt: false };
  assert.equal(getPlayerUnitPrice(p, { isGoalkeeper: true, memberType: 'DIARISTA' }), 27.5);
  assert.equal(getPlayerUnitPrice(p, { isGoalkeeper: true, memberType: 'MENSALISTA' }), 82.5);
});

test('goleiro com valor proprio paga esse valor', () => {
  const p = { ...base, priceGoalkeeper: 10, goalkeepersExempt: false };
  assert.equal(getPlayerUnitPrice(p, { isGoalkeeper: true, memberType: 'MENSALISTA' }), 10);
});

test('linha continua igual', () => {
  const p = { ...base, priceGoalkeeper: 0, goalkeepersExempt: true };
  assert.equal(getPlayerUnitPrice(p, { memberType: 'DIARISTA' }), 27.5);
  assert.equal(getPlayerUnitPrice(p, { memberType: 'MENSALISTA' }), 82.5);
  assert.equal(getPlayerUnitPrice({ price: 20, priceMonthly: null }, { memberType: 'MENSALISTA' }), 20);
});
