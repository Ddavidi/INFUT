// Gera o "Pix copia e cola" (BR Code estatico do Banco Central) com chave, valor e recebedor.
// O mesmo texto vira o QR code que qualquer app de banco le.

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC16-CCITT (poly 0x1021, inicio 0xFFFF), exigido no campo 63 */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Remove acentos e caracteres fora do padrao EMV, em maiusculas */
function sanitize(text: string, max: number): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .\-]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, max);
}

function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
}

/** Normaliza a chave como o Pix espera: CPF/CNPJ so numeros, telefone com +55, email minusculo */
export function normalizePixKey(rawKey: string): string {
  const key = rawKey.trim();
  if (key.includes('@')) return key.toLowerCase();
  // chave aleatoria (UUID)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) return key.toLowerCase();
  const digits = key.replace(/\D/g, '');
  const looksLikePhone = key.startsWith('+') || /\(\d{2}\)/.test(key);
  if (!looksLikePhone && digits.length === 14) return digits; // CNPJ
  if (!looksLikePhone && digits.length === 11 && isValidCpf(digits)) return digits; // CPF
  if (digits.length >= 10 && digits.length <= 13) {
    return digits.startsWith('55') && digits.length >= 12 ? `+${digits}` : `+55${digits}`;
  }
  return key;
}

interface BrCodeInput {
  pixKey: string;
  amount?: number | null;
  receiverName: string;
  city?: string | null;
  description?: string | null;
}

export function buildPixCopiaECola({ pixKey, amount, receiverName, city, description }: BrCodeInput): string {
  const gui = field('00', 'br.gov.bcb.pix');
  const key = field('01', normalizePixKey(pixKey));
  const desc = description ? field('02', sanitize(description, 40)) : '';
  const merchantAccount = field('26', gui + key + desc);

  let payload =
    field('00', '01') +
    merchantAccount +
    field('52', '0000') +
    field('53', '986') +
    (amount && amount > 0 ? field('54', amount.toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', sanitize(receiverName || 'RECEBEDOR', 25) || 'RECEBEDOR') +
    field('60', sanitize(city || 'BRASIL', 15) || 'BRASIL') +
    field('62', field('05', '***'));

  payload += '6304';
  return payload + crc16(payload);
}

/** Pix copia e cola da pelada para o valor do jogador (null se nao ha chave) */
export function buildPeladaPix(
  pelada: { pixKey: string | null; title: string; organizer: { name: string; region?: string | null } },
  amount: number
): string | null {
  if (!pelada.pixKey) return null;
  const city = (pelada.organizer.region || '').split('-').pop()?.trim() || 'BRASIL';
  return buildPixCopiaECola({
    pixKey: pelada.pixKey,
    amount,
    receiverName: pelada.organizer.name,
    city,
  });
}
