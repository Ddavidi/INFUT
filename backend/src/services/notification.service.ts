// Notificacoes: grava no sino do app e envia push (Web Push do PWA e Expo no app nativo).
// Envio e sempre "melhor esforco": falha de push nunca derruba a acao que gerou a notificacao.
import webpush from 'web-push';
import prisma from '../utils/prisma';
import { isMuted, NotificationPrefs, parsePrefs } from './automation';

export type NotificationType =
  | 'NEW_EDITION'
  | 'GAME_STARTED'
  | 'VOTING_OPEN'
  | 'MVP_REVEALED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_REPORTED'
  | 'PAYMENT_PENDING'
  | 'RSVP_PENDING'
  | 'PROMOTED_FROM_WAITLIST'
  | 'SPOT_OPENED'
  | 'GAME_TODAY'
  | 'TEST';

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  peladaId?: string | null;
  /** abre o app ja com a resposta rapida (Vou / Goleiro / Nao vou) */
  quickRsvp?: boolean;
}

let vapidReady: boolean | null = null;

function ensureVapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    vapidReady = false;
    return false;
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://infut.vercel.app', publicKey, privateKey);
  vapidReady = true;
  return true;
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

async function sendWebPush(sub: { id: string; endpoint: string; p256dh: string | null; auth: string | null }, payload: string) {
  if (!ensureVapid() || !sub.p256dh || !sub.auth) return;
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      payload,
      { TTL: 60 * 60 * 12 }
    );
  } catch (error: any) {
    // 404/410: o navegador cancelou a inscricao; limpa
    if (error?.statusCode === 404 || error?.statusCode === 410) {
      await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
    }
  }
}

async function sendExpoPush(tokens: string[], input: NotifyInput) {
  if (tokens.length === 0) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: input.title,
          body: input.body,
          sound: 'default',
          data: { peladaId: input.peladaId || null, type: input.type },
        }))
      ),
    });
  } catch {
    // sem rede: o aviso continua no sino do app
  }
}

export class NotificationService {
  /** Cria a notificacao para cada usuario e envia push para os aparelhos inscritos. */
  /** Devolve os usuarios que receberam (quem desligou esse tipo de aviso fica de fora). */
  async notify(
    userIds: (string | null | undefined)[],
    input: NotifyInput,
    options: { excludeUserId?: string } = {}
  ): Promise<string[]> {
    const candidates = Array.from(new Set(userIds.filter((id): id is string => Boolean(id)))).filter(
      (id) => id !== options.excludeUserId
    );
    if (candidates.length === 0) return [];

    // respeita quem desligou esse tipo de aviso
    let ids = candidates;
    try {
      const users = await prisma.user.findMany({
        where: { id: { in: candidates } },
        select: { id: true, notificationPrefs: true },
      });
      const muted = new Set(users.filter((u) => isMuted(parsePrefs(u.notificationPrefs), input.type)).map((u) => u.id));
      ids = candidates.filter((id) => !muted.has(id));
    } catch (error) {
      console.error('[notifications] falha ao ler preferencias', error);
    }
    if (ids.length === 0) return [];

    try {
      await prisma.notification.createMany({
        data: ids.map((userId) => ({
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          peladaId: input.peladaId || null,
        })),
      });
    } catch (error) {
      console.error('[notifications] falha ao gravar', error);
      return [];
    }

    try {
      const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: ids } } });
      const payload = JSON.stringify({
        title: input.title,
        body: input.body,
        url: input.peladaId ? `/?pelada=${input.peladaId}${input.quickRsvp ? '&rsvp=1' : ''}` : '/',
        tag: input.peladaId ? `${input.type}:${input.peladaId}` : input.type,
      });
      await Promise.all([
        ...subs.filter((s) => s.kind === 'WEB').map((s) => sendWebPush(s, payload)),
        sendExpoPush(
          subs.filter((s) => s.kind === 'EXPO').map((s) => s.endpoint),
          input
        ),
      ]);
    } catch (error) {
      console.error('[notifications] falha no push', error);
    }
    return ids;
  }

  /** Mesma notificacao ja enviada hoje para esse usuario/pelada? (evita repetir lembretes) */
  async alreadySentToday(userId: string, type: NotificationType, peladaId: string) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const found = await prisma.notification.findFirst({
      where: { userId, type, peladaId, createdAt: { gte: start } },
      select: { id: true },
    });
    return Boolean(found);
  }

  /** Ja mandou esse aviso para o usuario/pelada desde `since`? */
  async sentSince(userId: string, type: NotificationType, peladaId: string, since: Date) {
    const found = await prisma.notification.findFirst({
      where: { userId, type, peladaId, createdAt: { gte: since } },
      select: { id: true },
    });
    return Boolean(found);
  }

  async getPrefs(userId: string): Promise<NotificationPrefs> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
    return parsePrefs(user?.notificationPrefs);
  }

  async setPrefs(userId: string, partial: Partial<NotificationPrefs>): Promise<NotificationPrefs> {
    const next = { ...(await this.getPrefs(userId)), ...partial };
    await prisma.user.update({ where: { id: userId }, data: { notificationPrefs: JSON.stringify(next) } });
    return next;
  }

  async list(userId: string) {
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items, unread };
  }

  async unreadCount(userId: string) {
    return prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, id?: string) {
    await prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
  }

  async subscribe(
    userId: string,
    input: { kind: 'WEB' | 'EXPO'; endpoint: string; p256dh?: string | null; auth?: string | null }
  ) {
    await prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { userId, kind: input.kind, endpoint: input.endpoint, p256dh: input.p256dh || null, auth: input.auth || null },
      update: { userId, kind: input.kind, p256dh: input.p256dh || null, auth: input.auth || null },
    });
  }

  async unsubscribe(userId: string, endpoint: string) {
    await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  async hasSubscription(userId: string) {
    return (await prisma.pushSubscription.count({ where: { userId } })) > 0;
  }
}

export const notificationService = new NotificationService();
