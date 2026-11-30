// src/services/auth.service.ts
import prisma from '../utils/prisma';
import { hashPassword, comparePassword } from '../utils/password';
import { generateToken } from '../utils/jwt';
import { RegisterInput, LoginInput } from '../schemas/auth.schema';
import { isMailConfigured, sendMail } from '../utils/mailer';
import {
  canResend,
  checkCode,
  CODE_TTL_MS,
  generateCode,
  hashCode,
  verificationEmail,
} from './emailVerification';

function httpError(message: string, statusCode: number, extra: Record<string, unknown> = {}) {
  const error: any = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
}

export function normalizeInstagram(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const handle = raw.trim().replace(/^@+/, '').toLowerCase();
  return handle ? handle : null;
}

export class AuthService {
  async register(data: RegisterInput) {
    // Verificar se email ja existe
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      const error: any = new Error('E-mail ja cadastrado');
      error.statusCode = 409;
      throw error;
    }

    // Hash da senha
    const passwordHash = await hashPassword(data.password);

    // Criar usuario
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        sport: data.sport || null,
        position: data.position || null,
        photoUrl: data.photoUrl || null,
        instagram: normalizeInstagram(data.instagram),
        favoriteTeam: data.favoriteTeam?.trim() || null,
        idol: data.idol?.trim() || null,
        emailVerifyRequired: isMailConfigured(),
      },
      select: {
        id: true,
        name: true,
        email: true,
        sport: true,
        position: true,
        photoUrl: true,
        region: true,
        instagram: true,
        favoriteTeam: true,
        idol: true,
        createdAt: true,
      },
    });

    const verifyRequired = isMailConfigured();
    if (verifyRequired) {
      await this.sendVerificationCode(user.id).catch((error) => {
        console.error('[email] falha ao enviar codigo no cadastro', error);
      });
    }

    const token = generateToken({ userId: user.id, email: user.email, ...(verifyRequired ? { ev: false } : {}) });
    return { user: { ...user, emailVerified: !verifyRequired }, token };
  }

  /** Gera e envia um novo codigo (respeita 1 minuto entre envios). */
  async sendVerificationCode(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw httpError('Usuario nao encontrado', 404);
    if (!user.emailVerifyRequired) return { alreadyVerified: true, waitMs: 0 };
    const waitMs = canResend(user.emailCodeSentAt);
    if (waitMs > 0) throw httpError(`Aguarde ${Math.ceil(waitMs / 1000)}s para pedir outro código.`, 429, { waitMs });
    const code = generateCode();
    await prisma.user.update({
      where: { id: userId },
      data: {
        emailCodeHash: hashCode(userId, code),
        emailCodeExpiresAt: new Date(Date.now() + CODE_TTL_MS),
        emailCodeAttempts: 0,
        emailCodeSentAt: new Date(),
      },
    });
    const mail = verificationEmail(user.name, code);
    await sendMail({ to: user.email, ...mail });
    return { alreadyVerified: false, waitMs: 0 };
  }

  /** Esqueci a senha: manda um codigo para o e-mail (nao revela se a conta existe). */
  async forgotPassword(email: string) {
    if (!isMailConfigured()) {
      throw httpError('A recuperação por e-mail ainda não está ativada. Fale com o organizador.', 503);
    }
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } })
      || (await prisma.user.findUnique({ where: { email: email.trim() } }));
    if (!user) return { ok: true };
    const waitMs = canResend(user.emailCodeSentAt);
    if (waitMs > 0) throw httpError(`Aguarde ${Math.ceil(waitMs / 1000)}s para pedir outro código.`, 429, { waitMs });
    const code = generateCode();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailCodeHash: hashCode(user.id, code),
        emailCodeExpiresAt: new Date(Date.now() + CODE_TTL_MS),
        emailCodeAttempts: 0,
        emailCodeSentAt: new Date(),
      },
    });
    const first = (user.name || '').split(' ')[0] || 'Olá';
    await sendMail({
      to: user.email,
      subject: `Código para trocar a senha do INFUT: ${code}`,
      text: `${first}, seu código para criar uma senha nova no INFUT é ${code}. Ele vale por 30 minutos. Se não foi você que pediu, ignore este e-mail.`,
      html: verificationEmail(user.name, code).html.replace('confirme seu e-mail com este código', 'use este código para criar uma senha nova'),
    });
    return { ok: true };
  }

  /** Troca a senha com o codigo do e-mail e ja entra na conta. */
  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } })
      || (await prisma.user.findUnique({ where: { email: email.trim() } }));
    if (!user) throw httpError('Código incorreto ou vencido.', 400);
    const result = checkCode(
      { userId: user.id, codeHash: user.emailCodeHash, expiresAt: user.emailCodeExpiresAt, attempts: user.emailCodeAttempts },
      code
    );
    if (result !== 'OK') {
      if (result === 'WRONG') {
        await prisma.user.update({ where: { id: user.id }, data: { emailCodeAttempts: { increment: 1 } } });
      }
      const messages: Record<string, string> = {
        WRONG: 'Código incorreto. Confira o e-mail e tente de novo.',
        EXPIRED: 'Esse código venceu. Peça um novo.',
        TOO_MANY: 'Muitas tentativas. Peça um novo código.',
        NO_CODE: 'Peça um código para trocar a senha.',
      };
      throw httpError(messages[result], 400);
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hashPassword(newPassword),
        emailCodeHash: null,
        emailCodeExpiresAt: null,
        emailCodeAttempts: 0,
        // trocar a senha pelo e-mail tambem confirma o e-mail
        emailVerifyRequired: false,
      },
    });
    const token = generateToken({ userId: updated.id, email: updated.email });
    return { token, user: { ...this.publicUser(updated), emailVerified: true } };
  }

  /** Confere o codigo; certo devolve um token novo, ja com o e-mail confirmado. */
  async verifyEmail(userId: string, code: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw httpError('Usuario nao encontrado', 404);
    if (user.emailVerifyRequired) {
      const result = checkCode(
        { userId, codeHash: user.emailCodeHash, expiresAt: user.emailCodeExpiresAt, attempts: user.emailCodeAttempts },
        code
      );
      if (result !== 'OK') {
        if (result === 'WRONG') {
          await prisma.user.update({ where: { id: userId }, data: { emailCodeAttempts: { increment: 1 } } });
        }
        const messages: Record<string, string> = {
          WRONG: 'Código incorreto. Confira o e-mail e tente de novo.',
          EXPIRED: 'Esse código venceu. Peça um novo.',
          TOO_MANY: 'Muitas tentativas. Peça um novo código.',
          NO_CODE: 'Peça um código para confirmar seu e-mail.',
        };
        throw httpError(messages[result], 400, { code: `CODE_${result}` });
      }
      await prisma.user.update({
        where: { id: userId },
        data: { emailVerifyRequired: false, emailCodeHash: null, emailCodeExpiresAt: null, emailCodeAttempts: 0 },
      });
    }
    const token = generateToken({ userId: user.id, email: user.email });
    return { token, user: { ...this.publicUser(user), emailVerified: true } };
  }

  private publicUser(user: any) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      sport: user.sport,
      position: user.position,
      photoUrl: user.photoUrl,
      region: user.region,
      instagram: user.instagram,
      favoriteTeam: user.favoriteTeam,
      idol: user.idol,
      createdAt: user.createdAt,
    };
  }

  async login(data: LoginInput) {
    // Buscar usuario
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      const error: any = new Error('E-mail ou senha incorretos');
      error.statusCode = 401;
      throw error;
    }

    // Comparar senha
    const isValid = await comparePassword(data.password, user.passwordHash);

    if (!isValid) {
      const error: any = new Error('E-mail ou senha incorretos');
      error.statusCode = 401;
      throw error;
    }

    // Gerar token (sem e-mail confirmado, o token so serve para confirmar)
    const token = generateToken({
      userId: user.id,
      email: user.email,
      ...(user.emailVerifyRequired ? { ev: false } : {}),
    });

    return {
      user: {
        emailVerified: !user.emailVerifyRequired,
        id: user.id,
        name: user.name,
        email: user.email,
        sport: user.sport,
        position: user.position,
        photoUrl: user.photoUrl,
        region: user.region,
        instagram: user.instagram,
        favoriteTeam: user.favoriteTeam,
        idol: user.idol,
        createdAt: user.createdAt,
      },
      token,
    };
  }
}
