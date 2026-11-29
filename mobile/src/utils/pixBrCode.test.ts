// Testes do Pix copia e cola: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPixCopiaECola, crc16, normalizePixKey } from './pixBrCode';

test('CRC16 segue o padrao do Banco Central (CCITT-FALSE)', () => {
  assert.equal(crc16('123456789'), '29B1');
  const exemploManualBC =
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  assert.equal(crc16(exemploManualBC), '1D3D');
});

test('payload com valor, recebedor e cidade, terminando no CRC correto', () => {
  const p = buildPixCopiaECola({ pixKey: 'david@test.com', amount: 15, receiverName: 'David Nunes', city: 'Belo Horizonte' });
  assert.ok(p.startsWith('000201'));
  assert.ok(p.includes('0014br.gov.bcb.pix0114david@test.com'));
  assert.ok(p.includes('540515.00'), 'valor no campo 54');
  assert.ok(p.includes('5911DAVID NUNES'));
  assert.ok(p.includes('6014BELO HORIZONTE'));
  const body = p.slice(0, -4);
  assert.equal(p.slice(-4), crc16(body));
});

test('sem valor, o campo 54 nao aparece', () => {
  const p = buildPixCopiaECola({ pixKey: 'david@test.com', receiverName: 'David' });
  assert.ok(!p.includes('5405'));
});

test('nome com acento e longo e ajustado ao limite do padrao', () => {
  const p = buildPixCopiaECola({ pixKey: 'a@b.com', receiverName: 'João da Silva Pereira dos Santos Júnior' });
  assert.ok(p.includes('5925JOAO DA SILVA PEREIRA DOS'));
});

test('normaliza as chaves como o Pix espera', () => {
  assert.equal(normalizePixKey('(31) 99999-8888'), '+5531999998888');
  assert.equal(normalizePixKey('+55 31 99999-8888'), '+5531999998888');
  assert.equal(normalizePixKey('529.982.247-25'), '52998224725');
  assert.equal(normalizePixKey('12.345.678/0001-90'), '12345678000190');
  assert.equal(normalizePixKey('David@Test.com'), 'david@test.com');
  assert.equal(normalizePixKey('123E4567-E12B-12D1-A456-426655440000'), '123e4567-e12b-12d1-a456-426655440000');
});
