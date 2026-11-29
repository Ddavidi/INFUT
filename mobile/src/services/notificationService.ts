// Notificacoes do sino e inscricao de push
import api from './api';

export type NotificationType =
  | 'NEW_EDITION'
  | 'GAME_STARTED'
  | 'VOTING_OPEN'
  | 'MVP_REVEALED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_REPORTED'
  | 'PAYMENT_PENDING'
  | 'PROMOTED_FROM_WAITLIST'
  | 'SPOT_OPENED'
  | 'GAME_TODAY'
  | 'TEST';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  peladaId: string | null;
  readAt: string | null;
  createdAt: string;
}

export async function listNotifications(): Promise<{ items: AppNotification[]; unread: number }> {
  const response = await api.get('/notifications');
  return response.data;
}

export async function getUnreadCount(): Promise<number> {
  const response = await api.get('/notifications/unread-count');
  return response.data?.unread || 0;
}

/** Sem id: marca todas como lidas */
export async function markNotificationsRead(id?: string): Promise<void> {
  await api.post('/notifications/read', id ? { id } : {});
}

export type NotificationCategory = 'LIST' | 'GAME' | 'VOTING' | 'PAYMENT' | 'ORGANIZER';
export type NotificationPrefs = Record<NotificationCategory, boolean>;

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const response = await api.get('/notifications/preferences');
  return response.data;
}

export async function setNotificationPrefs(partial: Partial<NotificationPrefs>): Promise<NotificationPrefs> {
  const response = await api.put('/notifications/preferences', partial);
  return response.data;
}

export async function getPushConfig(): Promise<{ vapidPublicKey: string | null; subscribed: boolean }> {
  const response = await api.get('/notifications/push/config');
  return response.data;
}

export async function subscribePush(input: {
  kind: 'WEB' | 'EXPO';
  endpoint: string;
  p256dh?: string | null;
  auth?: string | null;
}): Promise<void> {
  await api.post('/notifications/push/subscribe', input);
}

export async function unsubscribePush(endpoint: string): Promise<void> {
  await api.post('/notifications/push/unsubscribe', { endpoint });
}

export async function sendTestPush(): Promise<void> {
  await api.post('/notifications/push/test');
}
