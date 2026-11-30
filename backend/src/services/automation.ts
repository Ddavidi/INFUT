// Regras puras das automacoes da pelada (lembrete do Pix, lista abrindo sozinha, votacao fechando sozinha)
// e das preferencias de notificacao. Sem banco, faceis de testar.

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AutomationConfig {
  /** Abre a lista da proxima edicao N dias antes do jogo (0 = desligado) */
  nextListDaysBefore: number;
  /** Fecha a votacao do MVP N horas depois de encerrar a pelada (0 = desligado) */
  closeVotingHours: number;
  /** Lembra quem nao pagou no dia seguinte e 3 dias depois do jogo (desligado ate o organizador ligar) */
  paymentReminder: boolean;
  /** Lembra quem ainda nao respondeu (2 dias antes e no dia do jogo) */
  rsvpReminder: boolean;
}

export const DEFAULT_AUTOMATION: AutomationConfig = {
  nextListDaysBefore: 0,
  closeVotingHours: 0,
  paymentReminder: false,
  rsvpReminder: true,
};

export const CLOSE_VOTING_OPTIONS = [0, 6, 12, 24, 48];

export function normalizeAutomation(raw: any): AutomationConfig {
  const r = raw && typeof raw === 'object' ? raw : {};
  const days = Number(r.nextListDaysBefore);
  const hours = Number(r.closeVotingHours);
  return {
    nextListDaysBefore: Number.isInteger(days) && days >= 0 && days <= 6 ? days : DEFAULT_AUTOMATION.nextListDaysBefore,
    closeVotingHours: CLOSE_VOTING_OPTIONS.includes(hours) ? hours : DEFAULT_AUTOMATION.closeVotingHours,
    paymentReminder: typeof r.paymentReminder === 'boolean' ? r.paymentReminder : DEFAULT_AUTOMATION.paymentReminder,
    rsvpReminder: typeof r.rsvpReminder === 'boolean' ? r.rsvpReminder : DEFAULT_AUTOMATION.rsvpReminder,
  };
}

/** Numero do dia no calendario de Brasilia (para comparar datas sem hora) */
function brtDayNumber(date: Date): number {
  return Math.floor((date.getTime() - BRT_OFFSET_MS) / DAY_MS);
}

/** Quantos dias de calendario (Brasilia) de `from` ate `to` */
export function calendarDaysBetween(from: Date, to: Date): number {
  return brtDayNumber(to) - brtDayNumber(from);
}

/** Lembrete automatico do Pix: no dia seguinte ao jogo e 3 dias depois. */
export const PAYMENT_REMINDER_DAYS = [1, 3];

export function isPaymentReminderDay(gameDate: Date, now: Date): boolean {
  return PAYMENT_REMINDER_DAYS.includes(calendarDaysBetween(gameDate, now));
}

/** Lembrete de resposta: 2 dias antes e no dia do jogo. */
export const RSVP_REMINDER_DAYS_BEFORE = [2, 0];

export function isRsvpReminderDay(gameDate: Date, now: Date): boolean {
  return RSVP_REMINDER_DAYS_BEFORE.includes(calendarDaysBetween(now, gameDate));
}

/** A lista da proxima edicao ja deve abrir? (faltam `daysBefore` dias ou menos para o jogo) */
export function shouldOpenNextList(nextGameDate: Date, daysBefore: number, now: Date): boolean {
  if (!daysBefore || daysBefore <= 0) return false;
  const daysUntil = calendarDaysBetween(now, nextGameDate);
  return daysUntil >= 0 && daysUntil <= daysBefore;
}

/** Quando a votacao fecha sozinha (null = nao fecha). Sem horario de encerramento, usa o fim previsto do jogo. */
export function votingDeadline(
  hours: number,
  finishedAt: string | Date | null | undefined,
  gameDate: Date,
  durationHours: number | null | undefined
): Date | null {
  if (!hours || hours <= 0) return null;
  const end = finishedAt
    ? new Date(finishedAt)
    : new Date(gameDate.getTime() + (durationHours || 2) * 60 * 60 * 1000);
  if (Number.isNaN(end.getTime())) return null;
  return new Date(end.getTime() + hours * 60 * 60 * 1000);
}

// ---------------- Preferencias de notificacao ----------------

export type NotificationCategory = 'LIST' | 'GAME' | 'VOTING' | 'PAYMENT' | 'ORGANIZER';

export const NOTIFICATION_CATEGORY: Record<string, NotificationCategory | null> = {
  NEW_EDITION: 'LIST',
  SPOT_OPENED: 'LIST',
  PROMOTED_FROM_WAITLIST: 'LIST',
  GAME_TODAY: 'LIST',
  GAME_STARTED: 'GAME',
  VOTING_OPEN: 'VOTING',
  MVP_REVEALED: 'VOTING',
  PAYMENT_CONFIRMED: 'PAYMENT',
  PAYMENT_PENDING: 'PAYMENT',
  RSVP_PENDING: 'LIST',
  PAYMENT_REPORTED: 'ORGANIZER',
  TEST: null,
};

export type NotificationPrefs = Record<NotificationCategory, boolean>;

export const DEFAULT_PREFS: NotificationPrefs = {
  LIST: true,
  GAME: true,
  VOTING: true,
  PAYMENT: true,
  ORGANIZER: true,
};

export function parsePrefs(raw: string | null | undefined): NotificationPrefs {
  let parsed: any = {};
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = {};
  }
  const out = { ...DEFAULT_PREFS };
  for (const key of Object.keys(DEFAULT_PREFS) as NotificationCategory[]) {
    if (typeof parsed?.[key] === 'boolean') out[key] = parsed[key];
  }
  return out;
}

/** O usuario desligou esse tipo de aviso? (o teste sempre chega) */
export function isMuted(prefs: NotificationPrefs, type: string): boolean {
  const category = NOTIFICATION_CATEGORY[type];
  if (!category) return false;
  return prefs[category] === false;
}
