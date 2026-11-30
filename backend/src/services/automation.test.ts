// Testes das automacoes e preferencias de notificacao (sem banco): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarDaysBetween,
  isMuted,
  isPaymentReminderDay,
  normalizeAutomation,
  parsePrefs,
  shouldOpenNextList,
  votingDeadline,
} from './automation';

test('configuracao das automacoes tem padrao seguro e valida valores', () => {
  assert.deepEqual(normalizeAutomation(undefined), { nextListDaysBefore: 0, closeVotingHours: 0, paymentReminder: false, rsvpReminder: true });
  assert.deepEqual(normalizeAutomation({ nextListDaysBefore: 2, closeVotingHours: 24, paymentReminder: false }), {
    nextListDaysBefore: 2,
    closeVotingHours: 24,
    paymentReminder: false,
    rsvpReminder: true,
  });
  assert.deepEqual(normalizeAutomation({ nextListDaysBefore: 9, closeVotingHours: 5 }), {
    nextListDaysBefore: 0,
    closeVotingHours: 0,
    paymentReminder: false,
    rsvpReminder: true,
  });
});

test('dias de calendario usam o horario de Brasilia', () => {
  // jogo terca 20h (23h UTC); quarta 9h (12h UTC) e "1 dia depois"
  const game = new Date('2026-11-24T23:00:00Z');
  assert.equal(calendarDaysBetween(game, new Date('2026-11-25T12:00:00Z')), 1);
  // jogo terca 22h30 BRT = quarta 01:30 UTC; ainda e terca em Brasilia
  const late = new Date('2026-11-25T01:30:00Z');
  assert.equal(calendarDaysBetween(late, new Date('2026-11-25T12:00:00Z')), 1);
  assert.equal(isPaymentReminderDay(game, new Date('2026-11-25T12:00:00Z')), true);
  assert.equal(isPaymentReminderDay(game, new Date('2026-11-26T12:00:00Z')), false);
  assert.equal(isPaymentReminderDay(game, new Date('2026-11-27T12:00:00Z')), true);
  assert.equal(isPaymentReminderDay(game, new Date('2026-11-24T12:00:00Z')), false);
});

test('lista abre N dias antes do proximo jogo', () => {
  const next = new Date('2026-12-01T23:00:00Z'); // terca 20h
  assert.equal(shouldOpenNextList(next, 2, new Date('2026-11-28T12:00:00Z')), false); // sabado: faltam 3
  assert.equal(shouldOpenNextList(next, 2, new Date('2026-11-29T12:00:00Z')), true); // domingo: faltam 2
  assert.equal(shouldOpenNextList(next, 2, new Date('2026-12-01T12:00:00Z')), true); // no dia
  assert.equal(shouldOpenNextList(next, 0, new Date('2026-12-01T12:00:00Z')), false); // desligado
  assert.equal(shouldOpenNextList(next, 2, new Date('2026-12-02T12:00:00Z')), false); // ja passou
});

test('votacao fecha X horas depois do fim', () => {
  const game = new Date('2026-11-24T23:00:00Z');
  assert.equal(votingDeadline(0, null, game, 2), null);
  assert.equal(votingDeadline(24, '2026-11-25T01:10:00.000Z', game, 2)!.toISOString(), '2026-11-26T01:10:00.000Z');
  // sem horario de encerramento: fim previsto (jogo + duracao)
  assert.equal(votingDeadline(12, null, game, 2)!.toISOString(), '2026-11-25T13:00:00.000Z');
});

test('preferencias de notificacao', () => {
  const prefs = parsePrefs('{"PAYMENT":false,"LIST":"x"}');
  assert.equal(prefs.PAYMENT, false);
  assert.equal(prefs.LIST, true);
  assert.equal(isMuted(prefs, 'PAYMENT_PENDING'), true);
  assert.equal(isMuted(prefs, 'PAYMENT_CONFIRMED'), true);
  assert.equal(isMuted(prefs, 'NEW_EDITION'), false);
  assert.equal(isMuted(prefs, 'TEST'), false);
  assert.deepEqual(parsePrefs('nao e json'), parsePrefs(null));
});

test('lembrete de resposta: 2 dias antes e no dia', () => {
  const { isRsvpReminderDay } = require('./automation');
  const game = new Date('2026-12-05T13:30:00Z'); // sabado 10h30
  assert.equal(isRsvpReminderDay(game, new Date('2026-12-03T12:00:00Z')), true); // quinta
  assert.equal(isRsvpReminderDay(game, new Date('2026-12-04T12:00:00Z')), false); // sexta
  assert.equal(isRsvpReminderDay(game, new Date('2026-12-05T12:00:00Z')), true); // no dia
  assert.equal(isRsvpReminderDay(game, new Date('2026-12-06T12:00:00Z')), false); // depois
});
