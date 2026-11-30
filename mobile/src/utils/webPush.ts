// Web Push do PWA: registra o service worker (/sw.js) e inscreve o navegador com a chave VAPID do servidor.
import { Platform } from 'react-native';
import { getPushConfig, subscribePush, unsubscribePush } from '../services/notificationService';

export type PushSupport =
  | 'supported'
  | 'unsupported' // navegador sem Push API
  | 'needs-install' // iPhone/iPad: so funciona com o app instalado na tela de inicio
  | 'native'; // app nativo (Expo), fora do escopo do Web Push

export type PushState = 'enabled' | 'disabled' | 'denied';

function w(): any {
  return typeof window !== 'undefined' ? (window as any) : null;
}

function isIos(): boolean {
  const nav = w()?.navigator;
  if (!nav) return false;
  const ua = String(nav.userAgent || '');
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && (nav.maxTouchPoints || 0) > 1);
}

function isStandalone(): boolean {
  const win = w();
  if (!win) return false;
  return Boolean(win.matchMedia?.('(display-mode: standalone)')?.matches || win.navigator?.standalone);
}

export function getPushSupport(): PushSupport {
  if (Platform.OS !== 'web') return 'native';
  const win = w();
  const supported = Boolean(win && 'serviceWorker' in win.navigator && 'PushManager' in win && 'Notification' in win);
  if (isIos() && !isStandalone()) return 'needs-install';
  return supported ? 'supported' : 'unsupported';
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<any> {
  const nav = w()!.navigator;
  const existing = await nav.serviceWorker.getRegistration('/');
  if (existing) return existing;
  await nav.serviceWorker.register('/sw.js', { scope: '/' });
  return nav.serviceWorker.ready;
}

/** Estado atual neste aparelho (sem pedir permissao). */
export async function getWebPushState(): Promise<PushState> {
  if (getPushSupport() !== 'supported') return 'disabled';
  const win = w()!;
  if (win.Notification.permission === 'denied') return 'denied';
  try {
    const reg = await win.navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub && win.Notification.permission === 'granted' ? 'enabled' : 'disabled';
  } catch {
    return 'disabled';
  }
}

/** Pede permissao, inscreve e envia ao servidor. Lanca Error com mensagem amigavel. */
export async function enableWebPush(): Promise<void> {
  const support = getPushSupport();
  if (support === 'needs-install') {
    throw new Error('No iPhone, instale o INFUT na tela de início (Compartilhar → Adicionar à Tela de Início) e ative por lá.');
  }
  if (support !== 'supported') {
    throw new Error('Este navegador não suporta notificações. Tente pelo Chrome ou instale o app.');
  }
  const config = await getPushConfig();
  if (!config.vapidPublicKey) {
    throw new Error('As notificações ainda não foram configuradas no servidor.');
  }

  const win = w()!;
  const permission = await win.Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'As notificações estão bloqueadas. Libere nas configurações do navegador para este site.'
        : 'Permissão não concedida.'
    );
  }

  const reg = await getRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
    });
  }
  const json = sub.toJSON();
  await subscribePush({
    kind: 'WEB',
    endpoint: json.endpoint,
    p256dh: json.keys?.p256dh || null,
    auth: json.keys?.auth || null,
  });
}

export async function disableWebPush(): Promise<void> {
  if (getPushSupport() !== 'supported') return;
  const reg = await w()!.navigator.serviceWorker.getRegistration('/');
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => undefined);
  await unsubscribePush(endpoint).catch(() => undefined);
}

/** Mantem a inscricao do aparelho ligada ao usuario logado (ex.: depois de trocar de conta). */
export async function refreshWebPushSubscription(): Promise<void> {
  if ((await getWebPushState()) !== 'enabled') return;
  try {
    const reg = await w()!.navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    const json = sub.toJSON();
    await subscribePush({ kind: 'WEB', endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth });
  } catch {
    // melhor esforco
  }
}

/** ?pelada=<id>[&rsvp=1] vindo do toque numa notificacao ou do link do WhatsApp */
export function takePeladaLinkFromUrl(): { peladaId: string; quickRsvp: boolean } | null {
  if (Platform.OS !== 'web') return null;
  const win = w();
  if (!win) return null;
  try {
    const url = new URL(win.location.href);
    const id = url.searchParams.get('pelada');
    if (!id) return null;
    const quickRsvp = url.searchParams.get('rsvp') === '1';
    url.searchParams.delete('pelada');
    url.searchParams.delete('rsvp');
    win.history?.replaceState?.({}, '', `${url.pathname}${url.search}${url.hash}` || '/');
    return /^[0-9a-f-]{20,40}$/i.test(id) ? { peladaId: id, quickRsvp } : null;
  } catch {
    return null;
  }
}

export function takePeladaIdFromUrl(): string | null {
  return takePeladaLinkFromUrl()?.peladaId || null;
}
