// Testes da confirmacao de e-mail por codigo: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canResend, checkCode, generateCode, hashCode, MAX_ATTEMPTS, verificationEmail } from './emailVerification';

test('codigo tem 6 digitos', () => {
  for (let i = 0; i < 50; i++) assert.match(generateCode(), /^\d{6}$/);
});

test('confere codigo certo, errado, vencido e tentativas', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  const state = { userId: 'u1', codeHash: hashCode('u1', '123456'), expiresAt: new Date('2026-11-29T12:30:00Z'), attempts: 0 };
  assert.equal(checkCode(state, '123456', now), 'OK');
  assert.equal(checkCode(state, ' 123456 ', now), 'OK');
  assert.equal(checkCode(state, '654321', now), 'WRONG');
  assert.equal(checkCode({ ...state, userId: 'u2' }, '123456', now), 'WRONG'); // codigo de outro usuario
  assert.equal(checkCode(state, '123456', new Date('2026-11-29T12:31:00Z')), 'EXPIRED');
  assert.equal(checkCode({ ...state, attempts: MAX_ATTEMPTS }, '123456', now), 'TOO_MANY');
  assert.equal(checkCode({ ...state, codeHash: null }, '123456', now), 'NO_CODE');
});

test('reenvio espera 1 minuto', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  assert.equal(canResend(null, now), 0);
  assert.equal(canResend(new Date('2026-11-29T11:59:30Z'), now), 30000);
  assert.equal(canResend(new Date('2026-11-29T11:58:00Z'), now), 0);
});

test('e-mail traz o codigo', () => {
  const m = verificationEmail('David Nunes', '042137');
  assert.match(m.subject, /042137/);
  assert.match(m.text, /^David, /);
  assert.match(m.html, /042137/);
});
