// Confirmacao de e-mail por codigo de 6 digitos
import crypto from 'crypto';

export const CODE_TTL_MS = 30 * 60 * 1000; // 30 min
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000; // 1 min

export function generateCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashCode(userId: string, code: string): string {
  const secret = process.env.JWT_SECRET || 'fallback-secret';
  return crypto.createHash('sha256').update(`${userId}:${code}:${secret}`).digest('hex');
}

export type CodeCheck = 'OK' | 'NO_CODE' | 'EXPIRED' | 'TOO_MANY' | 'WRONG';

export function checkCode(
  state: { userId: string; codeHash: string | null; expiresAt: Date | null; attempts: number },
  code: string,
  now = new Date()
): CodeCheck {
  if (!state.codeHash || !state.expiresAt) return 'NO_CODE';
  if (state.attempts >= MAX_ATTEMPTS) return 'TOO_MANY';
  if (state.expiresAt.getTime() < now.getTime()) return 'EXPIRED';
  const expected = Buffer.from(state.codeHash, 'hex');
  const given = Buffer.from(hashCode(state.userId, code.trim()), 'hex');
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? 'OK' : 'WRONG';
}

export function canResend(sentAt: Date | null, now = new Date()): number {
  if (!sentAt) return 0;
  return Math.max(0, RESEND_COOLDOWN_MS - (now.getTime() - sentAt.getTime()));
}

export function verificationEmail(name: string, code: string) {
  const first = (name || '').split(' ')[0] || 'Olá';
  const text =
    `${first}, seu código para confirmar o e-mail no INFUT é ${code}.\n\n` +
    'Ele vale por 30 minutos. Se não foi você que criou a conta, ignore este e-mail.';
  const html = `<!doctype html><html><body style="margin:0;background:#0A0D14;font-family:Arial,Helvetica,sans-serif;color:#E5E7EB">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#111827;border-radius:16px;padding:28px">
<tr><td style="font-size:22px;font-weight:800;color:#F97316;letter-spacing:1px">INFUT</td></tr>
<tr><td style="padding-top:16px;font-size:16px">${first}, confirme seu e-mail com este código:</td></tr>
<tr><td style="padding:20px 0;font-size:36px;font-weight:800;letter-spacing:10px;color:#FFFFFF">${code}</td></tr>
<tr><td style="font-size:13px;color:#9CA3AF">Ele vale por 30 minutos. Se não foi você que criou a conta, ignore este e-mail.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `Seu código do INFUT: ${code}`, text, html };
}
