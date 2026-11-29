// Testes das cores dos times: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTeamColor, guessTeamColor, textOnColor } from './teamColors';

test('cor deduzida pelo nome do time', () => {
  assert.equal(guessTeamColor('Time Branco'), '#F8FAFC');
  assert.equal(guessTeamColor('Time Preto'), '#111827');
  assert.equal(guessTeamColor('Time Azul'), '#2563EB');
  assert.equal(guessTeamColor('Time Azul Claro'), '#0EA5E9');
  assert.equal(guessTeamColor('Time Amarelo'), '#FACC15');
});

test('cor escolhida na configuracao vence a deduzida', () => {
  const cfg: any = { teamNames: ['Time Azul', 'Time B'], teamColors: { 'Time Azul': '#DC2626' } };
  assert.equal(getTeamColor(cfg, 'Time Azul'), '#DC2626');
  assert.equal(getTeamColor(cfg, 'Time B'), '#2563EB', 'sem cor e sem pista no nome, usa a sequencia padrao');
});

test('texto legivel sobre a cor do time', () => {
  assert.equal(textOnColor('#F8FAFC'), '#111827');
  assert.equal(textOnColor('#111827'), '#FFFFFF');
  assert.equal(textOnColor('#FACC15'), '#111827');
});
