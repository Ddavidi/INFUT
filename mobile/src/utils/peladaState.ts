// O que importa agora em uma pelada, do ponto de vista de quem esta usando o app.
// Usado no Inicio (cartao "Sua proxima pelada") e na tela da pelada.
import { Pelada } from '../types';
import { colors } from '../constants/theme';
import { formatBRL } from './masks';

export type NextActionKind = 'LIVE' | 'VOTE' | 'RESULT' | 'RSVP' | 'PAY' | 'START' | 'OPEN';

export interface NextAction {
  kind: NextActionKind;
  label: string;
}

export interface StatusChip {
  label: string;
  color: string;
  bg: string;
}

export function canManagePelada(p: Pelada): boolean {
  return p.myRole === 'ORGANIZER' || p.myRole === 'CO_ORGANIZER';
}

function myUnitPrice(p: Pelada): number {
  return typeof p.myPlayer?.unitPrice === 'number' ? p.myPlayer.unitPrice : 0;
}

export function getNextAction(p: Pelada): NextAction {
  if (p.status === 'IN_PROGRESS') return { kind: 'LIVE', label: 'Entrar ao vivo' };
  if (p.status === 'FINISHED') {
    return p.votingStatus === 'CLOSED'
      ? { kind: 'RESULT', label: 'Ver resultado' }
      : { kind: 'VOTE', label: 'Votar no MVP' };
  }
  if (!p.myStatus || p.myStatus === 'INVITED') return { kind: 'RSVP', label: 'Confirmar presença' };
  if (
    p.myStatus === 'CONFIRMED' &&
    p.myPlayer?.paymentStatus === 'PENDING' &&
    myUnitPrice(p) > 0 &&
    p.pixKey
  ) {
    return { kind: 'PAY', label: `Pagar ${formatBRL(myUnitPrice(p))} via Pix` };
  }
  if (canManagePelada(p)) return { kind: 'START', label: 'Iniciar pelada' };
  return { kind: 'OPEN', label: 'Ver pelada' };
}

/** Sua situacao na pelada: vai, espera, nao vai, sem resposta */
export function getMyStatusChip(p: Pelada): StatusChip {
  switch (p.myStatus) {
    case 'CONFIRMED':
      return {
        label: p.myPlayer?.isGoalkeeper ? 'Você vai · goleiro' : 'Você vai · linha',
        color: colors.success,
        bg: colors.successSoft,
      };
    case 'WAITLIST':
      return { label: 'Na lista de espera', color: colors.warning, bg: colors.warningSoft };
    case 'DECLINED':
      return { label: 'Você não vai', color: colors.textSecondary, bg: colors.surfaceLight };
    default:
      return { label: 'Sem resposta', color: colors.textSecondary, bg: colors.surfaceLight };
  }
}

/** Situacao do seu pagamento, quando houver valor a pagar */
export function getMyPaymentChip(p: Pelada): StatusChip | null {
  if (p.myStatus !== 'CONFIRMED' || !p.myPlayer) return null;
  const price = myUnitPrice(p);
  switch (p.myPlayer.paymentStatus) {
    case 'PENDING':
      return price > 0 ? { label: 'Pix pendente', color: colors.warning, bg: colors.warningSoft } : null;
    case 'WAITING_CONFIRMATION':
      return { label: 'Pix a confirmar', color: colors.info, bg: colors.infoSoft };
    case 'PAID':
      return price > 0 ? { label: 'Pago', color: colors.success, bg: colors.successSoft } : null;
    default:
      return null;
  }
}

/** Chip curto para as linhas de "Minhas peladas" */
export function getRowChip(p: Pelada): StatusChip {
  if (p.status === 'IN_PROGRESS') return { label: 'Ao vivo', color: colors.error, bg: colors.errorSoft };
  if (p.status === 'FINISHED') {
    return p.votingStatus === 'CLOSED'
      ? { label: 'Encerrada', color: colors.textSecondary, bg: colors.surfaceLight }
      : { label: 'Votar MVP', color: colors.gold, bg: colors.goldSoft };
  }
  const pay = getMyPaymentChip(p);
  if (pay && p.myPlayer?.paymentStatus === 'PENDING') return { ...pay, label: 'Pix' };
  if (!p.myStatus || p.myStatus === 'INVITED') return { label: 'Responder', color: colors.textSecondary, bg: colors.surfaceLight };
  return getMyStatusChip(p).label.startsWith('Você vai')
    ? { label: 'Confirmado', color: colors.success, bg: colors.successSoft }
    : getMyStatusChip(p);
}

const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export function weekdayShort(dateIso: string): string {
  return WEEKDAYS[new Date(dateIso).getDay()];
}

export function dayOfMonth(dateIso: string): string {
  return String(new Date(dateIso).getDate()).padStart(2, '0');
}

export function timeHHMM(dateIso: string): string {
  const d = new Date(dateIso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "hoje", "amanhã", "em 5 dias", "há 2 dias" */
export function relativeDay(dateIso: string, now = new Date()): string {
  const target = new Date(dateIso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(target) - startOf(now)) / 86400000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  if (diff > 1) return `em ${diff} dias`;
  return `há ${-diff} dias`;
}

/**
 * A pelada que merece destaque: uma ao vivo; senao a proxima (a partir de agora,
 * contando a duracao do jogo) em que voce nao recusou; senao uma com votacao aberta.
 */
export function pickFeaturedPelada(peladas: Pelada[], now = Date.now()): Pelada | null {
  const live = peladas.find((p) => p.status === 'IN_PROGRESS');
  if (live) return live;
  const upcoming = peladas
    .filter((p) => p.status === 'OPEN' && p.myStatus !== 'DECLINED')
    .filter((p) => new Date(p.dateTime).getTime() + (p.durationHours || 2) * 3600000 >= now)
    .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
  if (upcoming.length > 0) return upcoming[0];
  return peladas.find((p) => p.status === 'FINISHED' && p.votingStatus !== 'CLOSED') || null;
}

/** Ordem da lista: ao vivo, depois proximas por data, depois o resto */
export function sortPeladasForList(peladas: Pelada[]): Pelada[] {
  const rank = (p: Pelada) => (p.status === 'IN_PROGRESS' ? 0 : p.status === 'OPEN' ? 1 : 2);
  return [...peladas].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    return new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime();
  });
}
