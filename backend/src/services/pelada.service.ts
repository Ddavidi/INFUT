// src/services/pelada.service.ts
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { notificationService } from './notification.service';
import {
  AutomationConfig,
  isPaymentReminderDay,
  isRsvpReminderDay,
  normalizeAutomation,
  shouldOpenNextList,
  votingDeadline,
} from './automation';
import {
  balanceBySkill,
  buildMonthlyCash,
  buildTeamOfTheDay,
  defenseStatsFromMatches,
  lineupFormation,
  lineupSizeFor,
  parseLineupVote,
  buildSeasonAwards,
  CashEdition,
  combinedSkill,
  monthKeyOf,
  parseMonthKey,
  Season,
  seasonFromId,
  seasonOf,
  SkillHistory,
  skillFromHistory,
  StatLine,
} from './insights';
import {
  AddGuestInput,
  BatchCheckinInput,
  CreatePeladaInput,
  DrawTeamsInput,
  LiveGoalInput,
  LiveMatchupInput,
  LiveTimerInput,
  RecordMatchInput,
  TeamPhotoInput,
  RsvpInput,
  SetManualTeamsInput,
  AdjustTeamsInput,
  UpdateCheckinInput,
  UpdateGameConfigInput,
  UpdatePeladaInput,
  UpdatePeladaStatusInput,
  UpdateStatsInput,
} from '../schemas/pelada.schema';
import { assignImprovisedGoalkeepers, buildRotationRecord, rotateWinnerAtLimit, shuffleArray } from './rotation';

export type PeladaGameMode = 'WINNER_STAYS_QUEUE' | 'FIXED_TEAMS';
export type PeladaDrawMode = 'POSITION' | 'RANDOM' | 'MANUAL' | 'BALANCED';
export type PeladaVotingStatus = 'OPEN' | 'CLOSED';

export interface PeladaGameConfig {
  matchDurationMinutes: number;
  playersPerTeam: number;
  gameMode: PeladaGameMode;
  drawMode: PeladaDrawMode;
  fixedTeamsCount: number;
  teamNames: string[];
  maxConsecutiveWins?: number;
  maxMensalistas?: number;
  mensalistasLimitMode?: 'AUTO' | 'MANUAL';
  /** Escudo/foto de cada time, por nome do time (data URL ou http). */
  teamPhotos?: Record<string, string>;
  /** Cor de cada time (#RRGGBB), por nome do time. */
  teamColors?: Record<string, string>;
  /** Automacoes: lembrete do Pix, lista abrindo e votacao fechando sozinhas */
  automation?: AutomationConfig;
}

export interface LiveGoalEvent {
  id: string;
  teamName: string;
  scorerId: string | null;
  scorerName: string | null;
  assistId: string | null;
  assistName: string | null;
  ownGoal: boolean;
  minute: number | null;
  createdAt: string;
}

export interface LiveMatchTimer {
  running: boolean;
  /** epoch ms (relogio do servidor) do ultimo "iniciar" */
  startedAt: number | null;
  /** tempo acumulado antes do ultimo "iniciar" */
  accumulatedMs: number;
}

export interface LiveMatchState {
  teamAName: string;
  teamBName: string;
  events: LiveGoalEvent[];
  timer: LiveMatchTimer;
  /** quem passou por cada time durante a partida (substituicoes contam a partida) */
  seen?: Record<string, string[]>;
}

export interface DrawnTeamPlayer {
  id: string;
  name: string;
  position: string | null;
  isGoalkeeper: boolean;
  /** Jogador de linha que vai para o gol porque o time nao tem goleiro (nao segue as regras de goleiro). */
  improvisedGoalkeeper?: boolean;
}

export type RotationSource = 'QUEUE' | 'POOL' | 'TEAM' | 'OUTSIDE';

export interface RotationRecord {
  /** Frase curta: "Time Preto venceu (2a vitoria seguida) e fica" */
  headline: string;
  at: string;
  teams: {
    name: string;
    entered: { id: string; name: string; source: RotationSource; goalkeeper: boolean }[];
    left: { id: string; name: string }[];
  }[];
}

export interface DrawnTeam {
  name: string;
  players: DrawnTeamPlayer[];
  consecutiveWins?: number;
  /** Soma do nivel dos jogadores de linha no sorteio equilibrado */
  strength?: number;
}

export interface StoredTeamsEnvelope {
  version: 2;
  teams: DrawnTeam[];
  waitingQueue: DrawnTeamPlayer[];
  lastLoserPool: DrawnTeamPlayer[];
  lastRotationSummary: string | null;
  lastRotation?: RotationRecord | null;
  /** Estado antes da ultima partida encerrada, para "desfazer" */
  lastMatchUndo?: MatchUndo | null;
  config: PeladaGameConfig;
  votingStatus: PeladaVotingStatus;
  liveMatch?: LiveMatchState | null;
  /** Quando a pelada foi encerrada (base para fechar a votacao sozinha) */
  finishedAt?: string | null;
}

export interface MatchUndo {
  matchId: string;
  snapshot: Omit<StoredTeamsEnvelope, 'lastMatchUndo'>;
  matchesBefore: string | null;
  winIds: string[];
  /** estado logo apos encerrar; se mudar (gol, troca, chamada), o desfazer deixa de valer */
  afterKey: string;
}

export interface MatchRecord {
  id: string;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winner: string;
  finishedAt: string;
  events?: LiveGoalEvent[];
  /** quem estava em cada time nesta partida (para as estatisticas de defesa) */
  teamAPlayerIds?: string[];
  teamBPlayerIds?: string[];
  goalkeeperIds?: string[];
}

type PricedPelada = {
  price?: number | null;
  priceGoalkeeper?: number | null;
  priceMonthly?: number | null;
  goalkeepersExempt?: boolean;
};

/**
 * Valor que um participante deve pagar conforme o tipo (goleiro, mensalista ou avulso).
 * Goleiro: isento nao paga; senao paga o valor de goleiro (se definido) ou o mesmo do seu tipo (avulso/mensalista).
 */
export function getPlayerUnitPrice(
  pelada: PricedPelada,
  player: { isGoalkeeper?: boolean; memberType?: string | null }
): number {
  if (player.isGoalkeeper) {
    if (pelada.goalkeepersExempt) return 0;
    if (pelada.priceGoalkeeper && pelada.priceGoalkeeper > 0) return pelada.priceGoalkeeper;
  }
  if (player.memberType === 'MENSALISTA') {
    if (pelada.priceMonthly !== null && pelada.priceMonthly !== undefined) {
      return Math.max(0, pelada.priceMonthly);
    }
  }
  return Math.max(0, pelada.price || 0);
}

function isPeladaFree(pelada: PricedPelada): boolean {
  return (
    !(pelada.price && pelada.price > 0) &&
    !(pelada.priceGoalkeeper && pelada.priceGoalkeeper > 0) &&
    !(pelada.priceMonthly && pelada.priceMonthly > 0)
  );
}

/**
 * Quem participa das votacoes (MVP e selecao): quem foi a pelada.
 * Com chamada feita, so quem esta Presente; sem chamada, os confirmados que nao faltaram.
 */
export function votingPool<T extends { status?: string | null; attendanceStatus?: string | null }>(players: T[]): T[] {
  const confirmed = players.filter((p) => p.status === 'CONFIRMED');
  const present = confirmed.filter((p) => p.attendanceStatus === 'PRESENT');
  if (present.length > 0) return present;
  return confirmed.filter((p) => p.attendanceStatus !== 'NO_SHOW' && p.attendanceStatus !== 'INJURED');
}

/** Ordem alfabetica (ignora acento e maiuscula) */
export function byName(a: { displayName?: string; name?: string }, b: { displayName?: string; name?: string }) {
  return String(a.displayName ?? a.name ?? '').localeCompare(String(b.displayName ?? b.name ?? ''), 'pt-BR', {
    sensitivity: 'base',
  });
}

/** Ajusta EXEMPT/PENDING conforme o valor devido; nunca mexe em PAID/WAITING_CONFIRMATION. */
function resolvePaymentStatus(currentStatus: string | null | undefined, unitPrice: number): string {
  const current = currentStatus || 'PENDING';
  if (current === 'PAID' || current === 'WAITING_CONFIRMATION') return current;
  return unitPrice <= 0 ? 'EXEMPT' : 'PENDING';
}

function computeLiveScore(live: LiveMatchState) {
  const scoreA = live.events.filter((e) => e.teamName === live.teamAName).length;
  const scoreB = live.events.filter((e) => e.teamName === live.teamBName).length;
  return { scoreA, scoreB };
}

function getTimerElapsedMs(timer: LiveMatchTimer, now = Date.now()): number {
  const running = timer.running && timer.startedAt ? now - timer.startedAt : 0;
  return Math.max(0, (timer.accumulatedMs || 0) + running);
}

function newLiveMatch(teamAName: string, teamBName: string): LiveMatchState {
  return {
    teamAName,
    teamBName,
    events: [],
    timer: { running: false, startedAt: null, accumulatedMs: 0 },
  };
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const RECURRENCE_DAY_MAP: Record<string, number> = {
  DOM: 0,
  SEG: 1,
  TER: 2,
  QUA: 3,
  QUI: 4,
  SEX: 5,
  SAB: 6,
};

function calculateNextPeladaDate(
  currentDate: Date,
  recurrenceDaysStr?: string | null,
  recurrenceDayStr?: string | null
): Date {
  if (recurrenceDaysStr && recurrenceDaysStr.includes(',')) {
    const days = recurrenceDaysStr
      .split(',')
      .map((d) => RECURRENCE_DAY_MAP[d.trim().toUpperCase()])
      .filter((d) => typeof d === 'number');

    if (days.length >= 2) {
      for (let i = 1; i <= 7; i++) {
        const testDate = new Date(currentDate);
        testDate.setDate(testDate.getDate() + i);
        if (days.includes(testDate.getDay())) {
          while (testDate.getTime() < Date.now() - 3600000) {
            testDate.setDate(testDate.getDate() + 7);
          }
          return testDate;
        }
      }
    }
  }

  const nextDate = new Date(currentDate);
  nextDate.setDate(nextDate.getDate() + 7);
  while (nextDate.getTime() < Date.now() - 3600000) {
    nextDate.setDate(nextDate.getDate() + 7);
  }
  return nextDate;
}

function getPositionBucket(position: string | null | undefined): number {
  if (!position) return 3;
  const pos = normalizeText(position);
  if (
    pos.includes('zagueir') ||
    pos.includes('lateral') ||
    pos.includes('fixo') ||
    pos.includes('libero') ||
    pos.includes('defens')
  ) {
    return 0;
  }
  if (
    pos.includes('meia') ||
    pos.includes('meio') ||
    pos.includes('volante') ||
    pos.includes('armador') ||
    pos.includes('levantador') ||
    pos.includes('ala')
  ) {
    return 1;
  }
  if (
    pos.includes('atac') ||
    pos.includes('pivo') ||
    pos.includes('ponta') ||
    pos.includes('oposto') ||
    pos.includes('central')
  ) {
    return 2;
  }
  return 3;
}

export class PeladaService {
  private readonly peladaInclude = {
    organizer: {
      select: {
        id: true,
        name: true,
        email: true,
        photoUrl: true,
        region: true,
      },
    },
    players: {
      include: {
        user: {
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
          },
        },
      },
      orderBy: { joinedAt: 'asc' as const },
    },
  };

  private createHttpError(message: string, statusCode: number) {
    const error: any = new Error(message);
    error.statusCode = statusCode;
    return error;
  }

  private async generateUniqueInviteCode(): Promise<string> {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 15; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      const existing = await prisma.pelada.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    return `INF${Date.now().toString(36).slice(-5).toUpperCase()}`;
  }

  private buildVoteRanking(
    players: any[],
    field: 'votedMvpForId' | 'votedGoalkeeperForId'
  ) {
    const voteCounts: Record<string, number> = {};
    for (const p of players) {
      if (p[field]) {
        voteCounts[p[field]] = (voteCounts[p[field]] || 0) + 1;
      }
    }

    return Object.entries(voteCounts)
      .map(([playerId, votes]) => {
        const target = players.find((p: any) => p.id === playerId);
        return {
          playerId,
          displayName: target?.displayName || 'Jogador',
          votes,
        };
      })
      .sort((a, b) => b.votes - a.votes);
  }

  private safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  private getDefaultConfig(pelada: any): PeladaGameConfig {
    return {
      matchDurationMinutes: 10,
      playersPerTeam: pelada.playersPerTeam || 5,
      gameMode: 'WINNER_STAYS_QUEUE',
      drawMode: 'POSITION',
      fixedTeamsCount: 3,
      teamNames: ['Time Amarelo', 'Time Azul', 'Time Vermelho'],
      maxConsecutiveWins: 0,
      maxMensalistas: 0,
      mensalistasLimitMode: 'MANUAL',
    };
  }

  private parseTeamsEnvelope(pelada: any): StoredTeamsEnvelope {
    const defaultConfig = this.getDefaultConfig(pelada);
    const parsed = this.safeJsonParse<any>(pelada.teamsJson, null);

    if (!parsed) {
      return {
        version: 2,
        teams: [],
        waitingQueue: [],
        lastLoserPool: [],
        lastRotationSummary: null,
        config: defaultConfig,
        votingStatus: 'OPEN',
        liveMatch: null,
      };
    }

    if (Array.isArray(parsed)) {
      return {
        version: 2,
        teams: parsed,
        waitingQueue: [],
        lastLoserPool: [],
        lastRotationSummary: null,
        config: {
          ...defaultConfig,
          fixedTeamsCount: Math.max(2, parsed.length || 3),
          teamNames:
            parsed.length >= 2
              ? parsed.map((t: any, i: number) => t?.name || `Time ${i + 1}`)
              : defaultConfig.teamNames,
        },
        votingStatus: 'OPEN',
        liveMatch: null,
      };
    }

    const parsedConfig = parsed.config || {};
    const mergedTeamNames =
      Array.isArray(parsedConfig.teamNames) && parsedConfig.teamNames.length >= 2
        ? parsedConfig.teamNames
        : defaultConfig.teamNames;

    return {
      version: 2,
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      waitingQueue: Array.isArray(parsed.waitingQueue) ? parsed.waitingQueue : [],
      lastLoserPool: Array.isArray(parsed.lastLoserPool) ? parsed.lastLoserPool : [],
      lastRotationSummary:
        typeof parsed.lastRotationSummary === 'string' ? parsed.lastRotationSummary : null,
      config: {
        matchDurationMinutes:
          typeof parsedConfig.matchDurationMinutes === 'number'
            ? parsedConfig.matchDurationMinutes
            : defaultConfig.matchDurationMinutes,
        playersPerTeam:
          typeof parsedConfig.playersPerTeam === 'number'
            ? parsedConfig.playersPerTeam
            : defaultConfig.playersPerTeam,
        gameMode:
          parsedConfig.gameMode === 'FIXED_TEAMS' || parsedConfig.gameMode === 'WINNER_STAYS_QUEUE'
            ? parsedConfig.gameMode
            : defaultConfig.gameMode,
        drawMode:
          parsedConfig.drawMode === 'POSITION' ||
          parsedConfig.drawMode === 'RANDOM' ||
          parsedConfig.drawMode === 'MANUAL' ||
          parsedConfig.drawMode === 'BALANCED'
            ? parsedConfig.drawMode
            : defaultConfig.drawMode,
        fixedTeamsCount:
          typeof parsedConfig.fixedTeamsCount === 'number'
            ? parsedConfig.fixedTeamsCount
            : defaultConfig.fixedTeamsCount,
        teamNames: mergedTeamNames,
        maxConsecutiveWins:
          typeof parsedConfig.maxConsecutiveWins === 'number'
            ? parsedConfig.maxConsecutiveWins
            : defaultConfig.maxConsecutiveWins || 0,
        maxMensalistas:
          typeof parsedConfig.maxMensalistas === 'number' && parsedConfig.maxMensalistas >= 0
            ? parsedConfig.maxMensalistas
            : defaultConfig.maxMensalistas || 0,
        mensalistasLimitMode:
          parsedConfig.mensalistasLimitMode === 'AUTO' ? 'AUTO' : 'MANUAL',
        teamPhotos:
          parsedConfig.teamPhotos && typeof parsedConfig.teamPhotos === 'object'
            ? parsedConfig.teamPhotos
            : {},
        teamColors:
          parsedConfig.teamColors && typeof parsedConfig.teamColors === 'object'
            ? parsedConfig.teamColors
            : {},
        automation: normalizeAutomation(parsedConfig.automation),
      },
      finishedAt: typeof parsed.finishedAt === 'string' ? parsed.finishedAt : null,
      lastRotation:
        parsed.lastRotation && typeof parsed.lastRotation === 'object' && Array.isArray(parsed.lastRotation.teams)
          ? parsed.lastRotation
          : null,
      votingStatus: parsed.votingStatus === 'CLOSED' ? 'CLOSED' : 'OPEN',
      liveMatch: this.parseLiveMatch(parsed.liveMatch),
      lastMatchUndo:
        parsed.lastMatchUndo && typeof parsed.lastMatchUndo === 'object' && parsed.lastMatchUndo.snapshot
          ? parsed.lastMatchUndo
          : null,
    };
  }

  private parseLiveMatch(raw: any): LiveMatchState | null {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.teamAName !== 'string' || typeof raw.teamBName !== 'string') return null;
    const timer = raw.timer || {};
    return {
      teamAName: raw.teamAName,
      teamBName: raw.teamBName,
      events: Array.isArray(raw.events) ? raw.events : [],
      timer: {
        running: Boolean(timer.running),
        startedAt: typeof timer.startedAt === 'number' ? timer.startedAt : null,
        accumulatedMs: typeof timer.accumulatedMs === 'number' ? timer.accumulatedMs : 0,
      },
      ...(raw.seen && typeof raw.seen === 'object' ? { seen: raw.seen } : {}),
    };
  }

  /** Anota quem esta em cada time da partida em andamento (antes e depois de trocas). */
  private markSeen(envelope: StoredTeamsEnvelope) {
    const live = this.resolveLiveMatch(envelope);
    if (!live) return;
    const seen: Record<string, string[]> = { ...(live.seen || {}) };
    for (const name of [live.teamAName, live.teamBName]) {
      const team = envelope.teams.find((t) => t.name === name);
      if (!team) continue;
      seen[name] = Array.from(new Set([...(seen[name] || []), ...team.players.map((p) => p.id)]));
    }
    envelope.liveMatch = { ...live, seen };
  }

  /**
   * Partida em andamento: a salva no envelope ou, se ainda nao existir, a padrao
   * (os dois primeiros times em quadra).
   */
  private resolveLiveMatch(envelope: StoredTeamsEnvelope): LiveMatchState | null {
    const teamNames = envelope.teams.map((t) => t.name);
    const live = envelope.liveMatch;
    if (live && teamNames.includes(live.teamAName) && teamNames.includes(live.teamBName)) {
      return live;
    }
    if (envelope.teams.length >= 2) {
      return newLiveMatch(envelope.teams[0].name, envelope.teams[1].name);
    }
    return null;
  }

  /** Identificador de versao barato: muda sempre que a pelada ou qualquer participante muda. */
  private buildSyncVersion(
    peladaUpdatedAt: Date | string,
    playersMaxUpdatedAt: Date | string | null | undefined,
    playersCount: number
  ): string {
    const a = new Date(peladaUpdatedAt).getTime();
    const b = playersMaxUpdatedAt ? new Date(playersMaxUpdatedAt).getTime() : 0;
    return `${a}-${b}-${playersCount}`;
  }

  private formatPelada(pelada: any, currentUserId?: string) {
    // lista sempre em ordem alfabetica (a lista de espera continua pela ordem de chegada, no app)
    const players = (pelada.players || [])
      .map((p: any) => ({
        ...p,
        displayName: p.user?.name || p.guestName || 'Convidado',
      }))
      .sort(byName);

    const confirmedPlayers = players.filter((p: any) => p.status === 'CONFIRMED');
    const confirmedFieldCount = confirmedPlayers.filter((p: any) => !p.isGoalkeeper).length;
    const confirmedGoalkeepersCount = confirmedPlayers.filter((p: any) => p.isGoalkeeper).length;
    const waitlistCount = players.filter((p: any) => p.status === 'WAITLIST').length;

    const myPlayer = currentUserId
      ? players.find((p: any) => p.userId === currentUserId) || null
      : null;

    const myRole =
      pelada.organizerId === currentUserId
        ? 'ORGANIZER'
        : myPlayer?.role || null;

    const unitPrice = pelada.price || 0;
    const priceOf = (p: any) => getPlayerUnitPrice(pelada, p);
    const payableConfirmed = confirmedPlayers.filter((p: any) => p.paymentStatus !== 'EXEMPT');
    const paidPlayers = confirmedPlayers.filter((p: any) => p.paymentStatus === 'PAID');
    const paidCount = paidPlayers.length;
    const waitingCount = confirmedPlayers.filter((p: any) => p.paymentStatus === 'WAITING_CONFIRMATION').length;
    const pendingCount = confirmedPlayers.filter((p: any) => p.paymentStatus === 'PENDING').length;
    const exemptCount = confirmedPlayers.filter((p: any) => p.paymentStatus === 'EXEMPT').length;
    const sumPrices = (list: any[]) =>
      Number(list.reduce((sum: number, p: any) => sum + priceOf(p), 0).toFixed(2));

    for (const p of players) {
      p.unitPrice = priceOf(p);
    }

    const financialSummary = {
      unitPrice,
      goalkeeperPrice: getPlayerUnitPrice(pelada, { isGoalkeeper: true }),
      monthlyPrice: getPlayerUnitPrice(pelada, { memberType: 'MENSALISTA' }),
      totalExpected: sumPrices(payableConfirmed),
      totalPaid: sumPrices(paidPlayers),
      paidCount,
      waitingCount,
      pendingCount,
      exemptCount,
    };

    const envelope = this.parseTeamsEnvelope(pelada);
    const matches = this.safeJsonParse<MatchRecord[]>(pelada.matchesJson, []);
    const slotMetrics = this.computeFieldSlotMetrics(pelada, players);

    // so quem foi a pelada vota e recebe voto
    const eligibleVoters = votingPool(players);
    const votesCastCount = eligibleVoters.filter((p: any) => Boolean(p.votedMvpForId)).length;
    const eligibleVotersCount = eligibleVoters.length;

    const isVotingClosed = envelope.votingStatus === 'CLOSED';
    // so conta voto em quem foi a pelada (presente na chamada)
    const poolIds = new Set(eligibleVoters.map((p: any) => p.id));
    const mvpRanking = isVotingClosed
      ? this.buildVoteRanking(players, 'votedMvpForId').filter((e) => poolIds.has(e.playerId))
      : [];

    // Selecao da pelada: votos ficam secretos ate fechar a votacao
    const lineupSize = lineupSizeFor(envelope.config.playersPerTeam || pelada.playersPerTeam);
    const lineupVotes = eligibleVoters.map((p: any) => parseLineupVote(p.lineupVote)).filter(Boolean) as any[];
    const myLineupVote = myPlayer ? parseLineupVote(myPlayer.lineupVote) : null;
    let teamOfTheDay: any = null;
    if (isVotingClosed && lineupVotes.length > 0) {
      const mvpVotesById: Record<string, number> = {};
      for (const p of players) if (p.votedMvpForId) mvpVotesById[p.votedMvpForId] = (mvpVotesById[p.votedMvpForId] || 0) + 1;
      teamOfTheDay = buildTeamOfTheDay(
        lineupVotes,
        eligibleVoters.map((p: any) => ({
          id: p.id,
          name: p.displayName,
          photoUrl: p.user?.photoUrl || null,
          goals: p.goals || 0,
          assists: p.assists || 0,
          wins: p.wins || 0,
          ownGoals: p.ownGoals || 0,
          mvpVotes: mvpVotesById[p.id] || 0,
        })),
        lineupSize
      );
    }
    // quem ainda nao votou (so o nome; o voto continua secreto)
    const votingOpenNow = pelada.status === 'FINISHED' && !isVotingClosed;
    const who = (p: any) => ({ id: p.id, name: p.displayName, photoUrl: p.user?.photoUrl || null });
    const pendingVoters = votingOpenNow
      ? {
        mvp: eligibleVoters.filter((p: any) => !p.votedMvpForId).map(who),
        lineup: eligibleVoters.filter((p: any) => !parseLineupVote(p.lineupVote)).map(who),
      }
      : null;
    // depois de fechar, os votos ficam abertos: em quem cada um votou para MVP e a selecao que montou
    const byIdForBallot = new Map<string, any>(players.map((p: any) => [p.id, p]));
    const ballotPerson = (id: string | null | undefined) => {
      const t = id ? byIdForBallot.get(id) : null;
      return t ? { id: t.id, name: t.displayName, photoUrl: t.user?.photoUrl || null } : null;
    };
    const ballots = isVotingClosed
      ? players
        .map((p: any) => {
          const lv = parseLineupVote(p.lineupVote);
          const mvp = ballotPerson(p.votedMvpForId);
          if (!mvp && !lv) return null;
          return {
            voter: { id: p.id, name: p.displayName, photoUrl: p.user?.photoUrl || null },
            mvp,
            lineup: lv
              ? { goalkeeper: ballotPerson(lv.goalkeeperId), line: lv.lineIds.map((id) => ballotPerson(id)) }
              : null,
          };
        })
        .filter(Boolean)
      : null;
    for (const p of players) delete p.lineupVote;
    const goalkeeperRanking = isVotingClosed
      ? this.buildVoteRanking(players, 'votedGoalkeeperForId').filter((e) => poolIds.has(e.playerId))
      : [];

    const playersMaxUpdatedAt = (pelada.players || []).reduce(
      (max: number, p: any) => Math.max(max, new Date(p.updatedAt).getTime() || 0),
      0
    );
    const syncVersion = this.buildSyncVersion(
      pelada.updatedAt,
      playersMaxUpdatedAt ? new Date(playersMaxUpdatedAt) : null,
      (pelada.players || []).length
    );

    const live = pelada.status === 'IN_PROGRESS' ? this.resolveLiveMatch(envelope) : null;
    const liveMatch = live
      ? {
          ...live,
          ...computeLiveScore(live),
          elapsedMs: getTimerElapsedMs(live.timer),
        }
      : null;

    const { teamsJson, matchesJson, ...rest } = pelada;
    return {
      ...rest,
      syncVersion,
      serverNow: Date.now(),
      liveMatch,
      players,
      teams: envelope.teams,
      waitingQueue: envelope.waitingQueue,
      lastLoserPool: envelope.lastLoserPool,
      lastRotationSummary: envelope.lastRotationSummary,
      lastRotation: envelope.lastRotation || null,
      canUndoLastMatch: Boolean(
        envelope.lastMatchUndo && envelope.lastMatchUndo.afterKey === this.envelopeStateKey(envelope)
      ),
      gameConfig: envelope.config,
      mensalistasLimitMode: slotMetrics.mensalistasLimitMode,
      maxMensalistas: slotMetrics.effectiveMaxMensalistas,
      configuredMaxMensalistas: slotMetrics.configuredMaxMensalistas,
      confirmedMensalistasCount: slotMetrics.confirmedMensalistasCount,
      confirmedAvulsosCount: slotMetrics.confirmedAvulsosCount,
      declinedMensalistasCount: slotMetrics.declinedMensalistasCount,
      totalMensalistasCount: slotMetrics.totalMensalistasCount,
      reservedMensalistasSlots: slotMetrics.reservedMensalistasSlots,
      avulsoSlotsLimit: slotMetrics.avulsoSlotsLimit,
      votingStatus: envelope.votingStatus,
      votingClosesAt:
        pelada.status === 'FINISHED' && envelope.votingStatus === 'OPEN'
          ? votingDeadline(
            envelope.config.automation?.closeVotingHours || 0,
            envelope.finishedAt,
            new Date(pelada.dateTime),
            pelada.durationHours
          )?.toISOString() || null
          : null,
      votesCastCount,
      eligibleVotersCount,
      matches,
      confirmedCount: confirmedPlayers.length,
      confirmedFieldCount,
      confirmedGoalkeepersCount,
      waitlistCount,
      myRole,
      // "nao respondeu" (INVITED) aparece para a pessoa como ainda sem resposta
      myStatus: myPlayer && myPlayer.status !== 'INVITED' ? myPlayer.status : null,
      myPlayer,
      financialSummary,
      mvpRanking,
      goalkeeperRanking,
      /** ids de quem foi a pelada: so eles votam e recebem voto */
      votingCandidateIds: eligibleVoters.map((p: any) => p.id),
      pendingVoters,
      /** votos de cada um (so depois de fechar a votacao) */
      ballots,
      lineup: {
        size: lineupSize,
        formation: lineupFormation(lineupSize),
        votesCount: lineupVotes.length,
        myVote: myLineupVote,
        teamOfTheDay,
      },
    };
  }

  private async ensurePeladaExists(peladaId: string) {
    const pelada = await prisma.pelada.findUnique({
      where: { id: peladaId },
      include: { players: true },
    });
    if (!pelada) {
      throw this.createHttpError('Peladinha nao encontrada', 404);
    }
    return pelada;
  }

  private async ensureOrganizer(peladaId: string, userId: string) {
    const pelada = await this.ensurePeladaExists(peladaId);
    if (pelada.organizerId !== userId) {
      throw this.createHttpError('Somente o organizador principal tem permissao para esta acao', 403);
    }
    return pelada;
  }

  private async ensureCanManage(peladaId: string, userId: string) {
    const pelada = await this.ensurePeladaExists(peladaId);
    if (pelada.organizerId === userId) {
      return pelada;
    }
    const member = pelada.players.find((p) => p.userId === userId);
    if (!member || (member.role !== 'ORGANIZER' && member.role !== 'CO_ORGANIZER')) {
      throw this.createHttpError('Permissao restrita ao organizador ou co-organizadores', 403);
    }
    return pelada;
  }

  // ---------- nivel, temporadas e caixa ----------
  private playerKey(p: any): string {
    return p.userId ? `u:${p.userId}` : `g:${normalizeText(p.guestName || 'convidado')}`;
  }

  /** Historico de cada jogador nas edicoes ja jogadas da serie (base do nivel automatico). */
  private buildSkillHistory(editions: any[], excludeEditionId?: string): Map<string, SkillHistory> {
    const map = new Map<string, SkillHistory>();
    for (const e of editions) {
      if (e.id === excludeEditionId || e.status === 'OPEN') continue;
      const confirmed = (e.players || []).filter((p: any) => p.status === 'CONFIRMED');
      const votes = this.buildVoteRanking(confirmed, 'votedMvpForId');
      const mvpId = e.status === 'FINISHED' && votes[0] ? votes[0].playerId : null;
      for (const p of confirmed) {
        if (p.attendanceStatus === 'NO_SHOW') continue;
        const key = this.playerKey(p);
        const h = map.get(key) || { games: 0, goals: 0, assists: 0, wins: 0, mvps: 0 };
        h.games += 1;
        h.goals += p.goals || 0;
        h.assists += p.assists || 0;
        h.wins += p.wins || 0;
        if (mvpId && mvpId === p.id) h.mvps += 1;
        map.set(key, h);
      }
      // partidas com escalacao: jogos sem sofrer gol e saldo
      const keyById = new Map<string, string>((e.players || []).map((p: any) => [p.id, this.playerKey(p)]));
      const matches = this.safeJsonParse<MatchRecord[]>(e.matchesJson, []).filter(
        (m) => m.teamAPlayerIds && m.teamBPlayerIds
      );
      const defense = defenseStatsFromMatches(
        matches.map((m) => ({
          scoreA: m.scoreA,
          scoreB: m.scoreB,
          teamAPlayerIds: (m.teamAPlayerIds || []).map((id) => keyById.get(id)).filter(Boolean) as string[],
          teamBPlayerIds: (m.teamBPlayerIds || []).map((id) => keyById.get(id)).filter(Boolean) as string[],
        }))
      );
      for (const [key, d] of defense) {
        const h = map.get(key);
        if (!h) continue;
        h.matches = (h.matches || 0) + d.matches;
        h.cleanSheets = (h.cleanSheets || 0) + d.cleanSheets;
        h.plusMinus = (h.plusMinus || 0) + d.plusMinus;
      }
    }
    return map;
  }

  private async loadSkillRatings(seriesId: string): Promise<Map<string, number>> {
    const rows = await prisma.skillRating.findMany({ where: { seriesId } });
    return new Map(rows.map((r) => [r.playerKey, r.rating]));
  }

  /** Gols, assistencias, vitorias, jogos e MVPs somados num conjunto de edicoes. */
  private buildStatLines(editions: any[]): StatLine[] {
    const map = new Map<string, StatLine>();
    const ordered = [...editions].sort(
      (a, b) => new Date(a.dateTime || 0).getTime() - new Date(b.dateTime || 0).getTime()
    );
    const allMatches: any[] = [];
    const ensure = (p: any) => {
      const key = this.playerKey(p);
      const line =
        map.get(key) ||
        ({
          key,
          name: p.user?.name || p.guestName || 'Convidado',
          photoUrl: p.user?.photoUrl || null,
          userId: p.userId || null,
          games: 0,
          goals: 0,
          assists: 0,
          ownGoals: 0,
          wins: 0,
          mvps: 0,
          teamOfWeek: 0,
        } as StatLine);
      map.set(key, line);
      return line;
    };
    for (const edition of ordered) {
      const played = edition.status !== 'OPEN';
      const confirmed = (edition.players || []).filter((p: any) => p.status === 'CONFIRMED');
      const pool = new Set(votingPool(edition.players || []).map((p: any) => p.id));
      const votes = this.buildVoteRanking(confirmed, 'votedMvpForId').filter((v) => pool.has(v.playerId));
      const mvpWinnerId = edition.status === 'FINISHED' && votes[0] ? votes[0].playerId : null;
      const keyById = new Map<string, string>();
      for (const p of edition.players || []) keyById.set(p.id, this.playerKey(p));
      for (const p of confirmed) {
        const line = ensure(p);
        if (played) line.games += 1;
        line.goals += p.goals || 0;
        line.assists += p.assists || 0;
        line.ownGoals += p.ownGoals || 0;
        line.wins += p.wins || 0;
        if (mvpWinnerId && mvpWinnerId === p.id) line.mvps += 1;
      }
      // Selecao da semana desta edicao (votacao encerrada)
      if (edition.status === 'FINISHED' && edition.teamsJson !== undefined) {
        const env = this.parseTeamsEnvelope(edition);
        if (env.votingStatus === 'CLOSED') {
          const poolPlayers = votingPool(edition.players || []);
          const votesL = (edition.players || []).map((x: any) => parseLineupVote(x.lineupVote)).filter(Boolean) as any[];
          if (votesL.length > 0) {
            const team = buildTeamOfTheDay(
              votesL,
              poolPlayers.map((x: any) => ({
                id: x.id,
                name: x.user?.name || x.guestName || 'Jogador',
                photoUrl: x.user?.photoUrl || null,
                goals: x.goals || 0,
                assists: x.assists || 0,
                wins: x.wins || 0,
                ownGoals: x.ownGoals || 0,
                mvpVotes: 0,
              })),
              lineupSizeFor(env.config.playersPerTeam || edition.playersPerTeam)
            );
            for (const pick of [team.goalkeeper, ...team.line]) {
              if (!pick) continue;
              const target = (edition.players || []).find((x: any) => x.id === pick.id);
              if (target) ensure(target).teamOfWeek! += 1;
            }
          }
        }
      }
      // partidas com escalacao -> estatisticas de defesa (ids trocados pela chave do jogador)
      const matches = this.safeJsonParse<MatchRecord[]>(edition.matchesJson, []);
      for (const m of matches) {
        if (!m.teamAPlayerIds || !m.teamBPlayerIds) continue;
        const toKeys = (ids: string[] = []) => ids.map((id) => keyById.get(id)).filter(Boolean) as string[];
        allMatches.push({
          scoreA: m.scoreA,
          scoreB: m.scoreB,
          teamAPlayerIds: toKeys(m.teamAPlayerIds),
          teamBPlayerIds: toKeys(m.teamBPlayerIds),
          goalkeeperIds: toKeys(m.goalkeeperIds),
        });
      }
    }
    const defense = defenseStatsFromMatches(allMatches);
    for (const line of map.values()) {
      const d = defense.get(line.key);
      Object.assign(line, {
        matches: d?.matches || 0,
        cleanSheets: d?.cleanSheets || 0,
        goalsConceded: d?.goalsConceded || 0,
        plusMinus: d?.plusMinus || 0,
        bestUnbeaten: d?.bestUnbeaten || 0,
        gkMatches: d?.gkMatches || 0,
        gkCleanSheets: d?.gkCleanSheets || 0,
      });
    }
    return Array.from(map.values())
      .filter((e) => e.games > 0 || e.goals > 0 || e.assists > 0 || e.ownGoals > 0 || e.wins > 0 || (e.matches || 0) > 0)
      .sort(
        (a, b) =>
          b.goals - a.goals || b.assists - a.assists || b.mvps - a.mvps || b.wins - a.wins || a.name.localeCompare(b.name)
      );
  }

  /** Nivel manual (1-5) de um jogador, valido para todas as edicoes da pelada. null apaga. */
  async setSkillRating(peladaId: string, actorUserId: string, playerKey: string, rating: number | null) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const seriesId = pelada.seriesId || pelada.id;
    if (rating === null) {
      await prisma.skillRating.deleteMany({ where: { seriesId, playerKey } });
    } else {
      await prisma.skillRating.upsert({
        where: { seriesId_playerKey: { seriesId, playerKey } },
        create: { seriesId, playerKey, rating },
        update: { rating },
      });
    }
    return { ok: true, playerKey, rating };
  }

  /** Caixa somando todas as edicoes do mes (so organizador e coorganizadores). */
  async getMonthlyCash(peladaId: string, actorUserId: string, monthKey?: string) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const seriesId = pelada.seriesId || pelada.id;
    const month = parseMonthKey(monthKey, pelada.dateTime);
    const all = await prisma.pelada.findMany({
      where: { OR: [{ id: seriesId }, { seriesId }] },
      select: {
        id: true,
        dateTime: true,
        status: true,
        organizerId: true,
        price: true,
        priceGoalkeeper: true,
        priceMonthly: true,
        goalkeepersExempt: true,
        players: {
          where: { status: 'CONFIRMED' },
          include: { user: { select: { name: true, photoUrl: true } } },
        },
      },
      orderBy: { dateTime: 'asc' },
    });
    const months = Array.from(new Set([month.key, ...all.map((e) => monthKeyOf(e.dateTime))]))
      .sort()
      .reverse()
      .map((key) => ({ key, label: parseMonthKey(key).label }));
    const editions: CashEdition[] = all
      .filter((e) => e.dateTime >= month.start && e.dateTime < month.end)
      .map((e) => ({
        id: e.id,
        dateTime: e.dateTime,
        status: e.status,
        records: e.players.map((p: any) => ({
          key: this.playerKey(p),
          name: p.user?.name || p.guestName || 'Convidado',
          photoUrl: p.user?.photoUrl || null,
          isOrganizer: p.userId === e.organizerId,
          isMonthly: p.memberType === 'MENSALISTA' && !p.isGoalkeeper,
          amount: getPlayerUnitPrice(e as any, p),
          status: (p.paymentStatus || 'PENDING') as any,
        })),
      }));
    const cash = buildMonthlyCash(editions);
    const expenses = await prisma.expense.findMany({
      where: { seriesId, spentAt: { gte: month.start, lt: month.end } },
      orderBy: { spentAt: 'asc' },
    });
    const expensesTotal = Math.round(expenses.reduce((sum, e) => sum + e.amount, 0) * 100) / 100;
    return {
      month: month.key,
      label: month.label,
      months,
      ...cash,
      totals: {
        ...cash.totals,
        expenses: expensesTotal,
        balance: Math.round((cash.totals.received - expensesTotal) * 100) / 100,
      },
      expenses: expenses.map((e) => ({
        id: e.id,
        description: e.description,
        amount: e.amount,
        spentAt: e.spentAt.toISOString(),
      })),
      editions: cash.editions.map((e) => ({ ...e, dateTime: e.dateTime.toISOString() })),
      debtors: cash.debtors.map((d) => ({
        ...d,
        items: d.items.map((i) => ({ ...i, dateTime: i.dateTime.toISOString() })),
      })),
    };
  }

  /** Medalhas de temporada do usuario em todas as peladas que ele joga. */
  async getMyMedals(userId: string) {
    const memberships = await prisma.peladaPlayer.findMany({
      where: { userId },
      select: { pelada: { select: { id: true, seriesId: true } } },
    });
    const seriesIds = Array.from(new Set(memberships.map((m) => m.pelada.seriesId || m.pelada.id)));
    const medals: any[] = [];
    const now = Date.now();
    for (const seriesId of seriesIds) {
      const editions = await prisma.pelada.findMany({
        where: { OR: [{ id: seriesId }, { seriesId }] },
        select: {
          id: true,
          title: true,
          status: true,
          dateTime: true,
          matchesJson: true,
          teamsJson: true,
          playersPerTeam: true,
          players: {
            include: { user: { select: { id: true, name: true, photoUrl: true } } },
          },
        },
        orderBy: { dateTime: 'desc' },
      });
      if (editions.length === 0) continue;
      const title = editions[0].title;
      const bySeason = new Map<string, { season: Season; editions: any[] }>();
      for (const e of editions) {
        const season = seasonOf(e.dateTime);
        const group = bySeason.get(season.id) || { season, editions: [] };
        group.editions.push(e);
        bySeason.set(season.id, group);
      }
      for (const { season, editions: list } of bySeason.values()) {
        const played = list.filter((e) => e.status !== 'OPEN').length;
        if (played < 2) continue;
        for (const award of buildSeasonAwards(this.buildStatLines(list))) {
          if (!award.winners.some((w) => w.userId === userId)) continue;
          medals.push({
            seriesId,
            peladaTitle: title,
            seasonId: season.id,
            seasonLabel: season.shortLabel,
            inProgress: season.end.getTime() > now,
            kind: award.kind,
            title: award.title,
            value: award.value,
            unit: award.unit,
            shared: award.winners.length > 1,
          });
        }
      }
    }
    return medals.sort((a, b) => b.seasonId.localeCompare(a.seasonId) || a.peladaTitle.localeCompare(b.peladaTitle));
  }

  // ---------- notificacoes ----------
  private async confirmedUserIds(peladaId: string): Promise<string[]> {
    const rows = await prisma.peladaPlayer.findMany({
      where: { peladaId, status: 'CONFIRMED', userId: { not: null } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId as string);
  }

  private async managerUserIds(peladaId: string): Promise<string[]> {
    const p = await prisma.pelada.findUnique({
      where: { id: peladaId },
      select: { organizerId: true, players: { where: { role: 'CO_ORGANIZER' }, select: { userId: true } } },
    });
    if (!p) return [];
    return [p.organizerId, ...p.players.map((x) => x.userId).filter((id): id is string => Boolean(id))];
  }

  private formatWhenBrasilia(date: Date): string {
    const local = new Date(date.getTime() - 3 * 60 * 60 * 1000);
    const dd = String(local.getUTCDate()).padStart(2, '0');
    const mm = String(local.getUTCMonth() + 1).padStart(2, '0');
    const hh = String(local.getUTCHours()).padStart(2, '0');
    const mi = String(local.getUTCMinutes()).padStart(2, '0');
    return `${dd}/${mm} às ${hh}:${mi}`;
  }

  private computeFieldSlotMetrics(
    pelada: { maxPlayers?: number | null; teamsJson?: string | null; playersPerTeam?: number },
    players: Array<{
      userId?: string | null;
      status: string;
      isGoalkeeper: boolean;
      memberType?: string | null;
    }>,
    excludeUserId?: string
  ) {
    const envelope = this.parseTeamsEnvelope(pelada);
    const maxPlayers =
      typeof pelada.maxPlayers === 'number' && pelada.maxPlayers > 0
        ? pelada.maxPlayers
        : null;
    const mensalistasLimitMode: 'AUTO' | 'MANUAL' =
      envelope.config.mensalistasLimitMode === 'AUTO' ? 'AUTO' : 'MANUAL';
    const configuredMaxMensalistas = Math.max(0, envelope.config.maxMensalistas || 0);

    // Total de mensalistas cadastrados na pelada (sempre usa a lista completa para calcular a cota)
    const totalMensalistasCount = players.filter(
      (p) => p.memberType === 'MENSALISTA'
    ).length;

    const effectiveMaxMensalistas =
      mensalistasLimitMode === 'AUTO'
        ? totalMensalistasCount
        : configuredMaxMensalistas;

    const relevant = excludeUserId
      ? players.filter((p) => p.userId !== excludeUserId)
      : players;

    const confirmedAll = relevant.filter((p) => p.status === 'CONFIRMED');
    const confirmedMensalistasCount = confirmedAll.filter(
      (p) => p.memberType === 'MENSALISTA'
    ).length;
    const confirmedAvulsosCount = confirmedAll.filter(
      (p) => p.memberType !== 'MENSALISTA'
    ).length;
    const declinedMensalistasCount = relevant.filter(
      (p) => p.status === 'DECLINED' && p.memberType === 'MENSALISTA'
    ).length;

    const reservedMensalistasSlots =
      effectiveMaxMensalistas > 0
        ? Math.min(
            maxPlayers ?? Number.MAX_SAFE_INTEGER,
            Math.max(
              confirmedMensalistasCount,
              Math.max(0, effectiveMaxMensalistas - declinedMensalistasCount)
            )
          )
        : confirmedMensalistasCount;

    const avulsoSlotsLimit =
      maxPlayers !== null ? Math.max(0, maxPlayers - reservedMensalistasSlots) : null;

    return {
      maxPlayers,
      mensalistasLimitMode,
      configuredMaxMensalistas,
      effectiveMaxMensalistas,
      confirmedTotalCount: confirmedAll.length,
      confirmedMensalistasCount,
      confirmedAvulsosCount,
      declinedMensalistasCount,
      totalMensalistasCount,
      reservedMensalistasSlots,
      avulsoSlotsLimit,
    };
  }

  private async promoteFromWaitlistIfPossible(peladaId: string) {
    const pelada = await prisma.pelada.findUnique({
      where: { id: peladaId },
      include: {
        players: {
          orderBy: { joinedAt: 'asc' },
        },
      },
    });
    if (!pelada) return;

    const waitlistPlayers = pelada.players.filter((p) => p.status === 'WAITLIST');
    if (waitlistPlayers.length === 0) return;

    const metrics = this.computeFieldSlotMetrics(pelada, pelada.players);
    const totalSlotsAvailable =
      metrics.maxPlayers !== null
        ? Math.max(0, metrics.maxPlayers - metrics.confirmedTotalCount)
        : waitlistPlayers.length;

    if (totalSlotsAvailable <= 0) return;

    // Ordem de chegada (joinedAt asc): mensalistas tem prioridade sobre avulsos
    const waitlistMensalistas = waitlistPlayers.filter(
      (p) => p.memberType === 'MENSALISTA'
    );
    const waitlistAvulsos = waitlistPlayers.filter(
      (p) => p.memberType !== 'MENSALISTA'
    );

    const toPromote: typeof waitlistPlayers = [];

    // 1. Mensalistas tem prioridade por ordem de confirmacao (joinedAt)
    const promotedMensalistas = waitlistMensalistas.slice(0, totalSlotsAvailable);
    toPromote.push(...promotedMensalistas);

    // 2. Avulsos so entram dentro da cota disponivel para avulsos
    const remainingTotalSlots = Math.max(0, totalSlotsAvailable - promotedMensalistas.length);
    if (remainingTotalSlots > 0 && waitlistAvulsos.length > 0) {
      const avulsoSlotsRemaining =
        metrics.avulsoSlotsLimit !== null
          ? Math.max(0, metrics.avulsoSlotsLimit - metrics.confirmedAvulsosCount)
          : remainingTotalSlots;

      const avulsosToPromoteCount = Math.min(remainingTotalSlots, avulsoSlotsRemaining);
      if (avulsosToPromoteCount > 0) {
        toPromote.push(...waitlistAvulsos.slice(0, avulsosToPromoteCount));
      }
    }

    if (toPromote.length === 0) return;

    await prisma.peladaPlayer.updateMany({
      where: { id: { in: toPromote.map((p) => p.id) } },
      data: { status: 'CONFIRMED' },
    });

    await notificationService.notify(
      toPromote.map((p) => p.userId),
      {
        type: 'PROMOTED_FROM_WAITLIST',
        title: 'Abriu vaga: você está confirmado',
        body: `${pelada.title}: você saiu da lista de espera e vai jogar.`,
        peladaId,
      }
    );
  }

  private deduplicateBySeries(peladas: any[]): any[] {
    const seriesMap = new Map<string, any>();
    const now = Date.now();

    for (const p of peladas) {
      const sId = p.seriesId || p.id;
      const existing = seriesMap.get(sId);
      if (!existing) {
        seriesMap.set(sId, p);
      } else {
        const existingIsFinished = existing.status === 'FINISHED';
        const currentIsFinished = p.status === 'FINISHED';

        if (existingIsFinished && !currentIsFinished) {
          seriesMap.set(sId, p);
        } else if (!existingIsFinished && !currentIsFinished) {
          const existingDate = new Date(existing.dateTime).getTime();
          const currentDate = new Date(p.dateTime).getTime();
          if (currentDate >= now && (existingDate < now || currentDate < existingDate)) {
            seriesMap.set(sId, p);
          }
        } else if (existingIsFinished && currentIsFinished) {
          const existingDate = new Date(existing.dateTime).getTime();
          const currentDate = new Date(p.dateTime).getTime();
          if (currentDate > existingDate) {
            seriesMap.set(sId, p);
          }
        }
      }
    }
    return Array.from(seriesMap.values());
  }

  async create(organizerId: string, data: CreatePeladaInput) {
    const organizer = await prisma.user.findUnique({
      where: { id: organizerId },
      select: { id: true, position: true },
    });

    if (!organizer) {
      throw this.createHttpError('Usuario organizador nao encontrado', 404);
    }

    const inviteCode = await this.generateUniqueInviteCode();
    const goalkeepersExempt = data.goalkeepersExempt ?? true;
    const seriesId = crypto.randomUUID();
    const initialMaxMensalistas =
      typeof data.maxMensalistas === 'number' && data.maxMensalistas > 0
        ? data.maxMensalistas
        : 0;
    const initialMensalistasMode: 'AUTO' | 'MANUAL' =
      data.mensalistasLimitMode === 'AUTO' ? 'AUTO' : 'MANUAL';
    const initialTeamsJson =
      initialMaxMensalistas > 0 || initialMensalistasMode === 'AUTO'
        ? JSON.stringify({
            version: 2,
            teams: [],
            waitingQueue: [],
            lastLoserPool: [],
            lastRotationSummary: null,
            config: {
              ...this.getDefaultConfig({ playersPerTeam: data.playersPerTeam ?? 5 }),
              maxMensalistas: initialMaxMensalistas,
              mensalistasLimitMode: initialMensalistasMode,
            },
            votingStatus: 'OPEN',
            liveMatch: null,
          })
        : null;

    const pelada = await prisma.pelada.create({
      data: {
        seriesId,
        title: data.title,
        sport: data.sport,
        dateTime: new Date(data.dateTime),
        location: data.location,
        locationAddress: data.locationAddress,
        price: data.price,
        priceGoalkeeper: data.priceGoalkeeper ?? null,
        priceMonthly: data.priceMonthly ?? null,
        isRecurring: data.isRecurring ?? false,
        recurrenceDay: data.recurrenceDay,
        recurrenceDays: (data as any).recurrenceDays || null,
        maxPlayers: data.maxPlayers,
        inviteCode,
        isPublic: data.isPublic ?? true,
        pixKey: data.pixKey || null,
        goalkeepersExempt,
        playersPerTeam: data.playersPerTeam ?? 5,
        cancelDeadlineHours: data.cancelDeadlineHours ?? 4,
        durationHours: data.durationHours ?? 2,
        whatsappGroupUrl: data.whatsappGroupUrl?.trim() || null,
        ...(initialTeamsJson ? { teamsJson: initialTeamsJson } : {}),
        organizerId,
        players: {
          create: {
            userId: organizerId,
            role: 'ORGANIZER',
            status: 'CONFIRMED',
            isGoalkeeper: false,
            memberType: 'MENSALISTA',
            position: organizer.position,
            paymentStatus: (data.price || 0) > 0 ? 'PAID' : 'EXEMPT',
          },
        },
      },
    });

    return this.getById(pelada.id, organizerId);
  }

  async list(userId: string) {
    const peladas = await prisma.pelada.findMany({
      where: {
        OR: [
          { organizerId: userId },
          { players: { some: { userId } } },
        ],
      },
      include: this.peladaInclude,
      orderBy: { dateTime: 'asc' },
    });

    const deduplicated = this.deduplicateBySeries(peladas);
    return deduplicated.map((p) => {
      const formatted: any = this.formatPelada(p, userId);
      // a edicao anterior pode ter saido da lista com a votacao ainda aberta
      const sId = p.seriesId || p.id;
      const pending = peladas
        .filter(
          (e: any) =>
            e.id !== p.id &&
            (e.seriesId || e.id) === sId &&
            e.status === 'FINISHED' &&
            this.parseTeamsEnvelope(e).votingStatus === 'OPEN'
        )
        .sort((a: any, b: any) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime())[0];
      formatted.openVotingEdition = pending ? { id: pending.id, dateTime: pending.dateTime.toISOString() } : null;
      return formatted;
    });
  }

  async explore(
    userId: string,
    filters: { sport?: string; region?: string; search?: string }
  ) {
    const where: any = {
      isPublic: true,
    };

    if (filters.sport && filters.sport.trim() && filters.sport !== 'Todos') {
      where.sport = filters.sport.trim();
    }

    const peladas = await prisma.pelada.findMany({
      where,
      include: this.peladaInclude,
      orderBy: { dateTime: 'asc' },
    });

    let filtered = peladas;

    if (filters.region && filters.region.trim()) {
      const regionQuery = normalizeText(filters.region);
      filtered = filtered.filter((p) => {
        const haystacks = [
          p.location,
          p.locationAddress || '',
          p.organizer?.region || '',
        ];
        return haystacks.some((h) => normalizeText(h).includes(regionQuery));
      });
    }

    if (filters.search && filters.search.trim()) {
      const searchQuery = normalizeText(filters.search);
      filtered = filtered.filter((p) => {
        const haystacks = [
          p.title,
          p.sport,
          p.location,
          p.locationAddress || '',
          p.organizer?.name || '',
          p.organizer?.region || '',
          p.inviteCode,
        ];
        return haystacks.some((h) => normalizeText(h).includes(searchQuery));
      });
    }

    const deduplicated = this.deduplicateBySeries(filtered);
    return deduplicated.map((p) => this.formatPelada(p, userId));
  }

  async getById(peladaId: string, currentUserId?: string) {
    let pelada = await prisma.pelada.findUnique({
      where: { id: peladaId },
      include: this.peladaInclude,
    });

    if (!pelada) {
      throw this.createHttpError('Peladinha nao encontrada', 404);
    }

    // votacao com prazo vencido fecha na hora em que alguem abre a pelada
    if (await this.closeVotingIfDue(pelada)) {
      pelada = (await prisma.pelada.findUnique({ where: { id: peladaId }, include: this.peladaInclude }))!;
    }

    const seriesId = pelada.seriesId || pelada.id;

    // Fetch all editions of this series
    const seriesEditions = await prisma.pelada.findMany({
      where: {
        OR: [
          { seriesId },
          { id: seriesId },
          { id: pelada.id },
        ],
      },
      include: {
        players: {
          include: {
            user: { select: { id: true, name: true, photoUrl: true, position: true } },
          },
        },
      },
      orderBy: { dateTime: 'desc' },
    });

    const now = Date.now();

    // Determine upcoming/active edition of this series
    let activeUpcoming = seriesEditions.find(
      (p) =>
        p.status !== 'FINISHED' &&
        new Date(p.dateTime).getTime() >= now - (p.durationHours || 2) * 3600000
    );
    if (!activeUpcoming) {
      activeUpcoming = seriesEditions[0];
    }

    const pastEditions = seriesEditions
      .filter(
        (p) =>
          p.id !== pelada.id &&
          (p.status === 'FINISHED' ||
            new Date(p.dateTime).getTime() < now - (p.durationHours || 2) * 3600000)
      )
      .map((p) => {
        const matches = this.safeJsonParse<MatchRecord[]>(p.matchesJson, []);
        const env = this.parseTeamsEnvelope(p);
        const pPlayers = (p.players || []).map((pl: any) => ({
          ...pl,
          displayName: pl.user?.name || pl.guestName || 'Jogador',
        }));
        // MVP so aparece depois de fechar a votacao, e so conta voto em quem foi
        const pool = new Set(votingPool(pPlayers).map((x: any) => x.id));
        const mvpRanking = this.buildVoteRanking(pPlayers, 'votedMvpForId').filter((e) => pool.has(e.playerId));
        const votingClosed = env.votingStatus === 'CLOSED';
        const topMvp = votingClosed && mvpRanking.length > 0 ? mvpRanking[0] : null;

        return {
          id: p.id,
          title: p.title,
          dateTime: p.dateTime.toISOString(),
          durationHours: p.durationHours,
          status: p.status,
          votingStatus: env.votingStatus,
          inviteCode: p.inviteCode,
          matchesCount: matches.length,
          matches,
          confirmedCount: p.players.filter((pl) => pl.status === 'CONFIRMED').length,
          teams: env.teams,
          mvp: topMvp,
        };
      });

    const formatted: any = this.formatPelada(pelada, currentUserId);
    if (formatted.myRole === 'ORGANIZER' || formatted.myRole === 'CO_ORGANIZER') {
      const ratings = await this.loadSkillRatings(seriesId);
      const history = this.buildSkillHistory(seriesEditions, pelada.id);
      for (const p of formatted.players || []) {
        const key = this.playerKey(p);
        const h = history.get(key);
        p.skillKey = key;
        p.skillRating = ratings.get(key) ?? null;
        p.skillAuto = Math.round(skillFromHistory(h) * 10) / 10;
        p.skillGames = h?.games || 0;
      }
    }
    return {
      ...formatted,
      seriesId,
      pastEditionsCount: pastEditions.length,
      pastEditions,
      /** edicoes anteriores encerradas com a votacao ainda aberta */
      openVotingEditions: pastEditions
        .filter((e) => e.status === 'FINISHED' && e.votingStatus === 'OPEN')
        .map((e) => ({ id: e.id, dateTime: e.dateTime })),
      activeEditionId: activeUpcoming ? activeUpcoming.id : pelada.id,
      isLatestEdition: activeUpcoming ? activeUpcoming.id === pelada.id : true,
    };
  }

  async getPublicByInviteCode(inviteCode: string) {
    const normalizedCode = inviteCode.trim().toUpperCase();
    const pelada = await prisma.pelada.findUnique({
      where: { inviteCode: normalizedCode },
      select: { id: true },
    });

    if (!pelada) {
      throw this.createHttpError('Codigo de convite nao encontrado', 404);
    }

    return this.getById(pelada.id);
  }

  async update(peladaId: string, userId: string, data: UpdatePeladaInput) {
    const pelada = await this.ensureOrganizer(peladaId, userId);

    const { maxMensalistas, mensalistasLimitMode, ...restData } = data;
    const updateData: any = { ...restData };
    if (restData.dateTime) {
      updateData.dateTime = new Date(restData.dateTime);
    }

    if (maxMensalistas !== undefined || mensalistasLimitMode !== undefined) {
      const envelope = this.parseTeamsEnvelope(pelada);
      if (maxMensalistas !== undefined) {
        envelope.config.maxMensalistas =
          maxMensalistas !== null && maxMensalistas > 0 ? maxMensalistas : 0;
      }
      if (mensalistasLimitMode !== undefined) {
        envelope.config.mensalistasLimitMode =
          mensalistasLimitMode === 'AUTO' ? 'AUTO' : 'MANUAL';
      }
      updateData.teamsJson = JSON.stringify(envelope);
    }

    const updated = await prisma.pelada.update({
      where: { id: peladaId },
      data: updateData,
      include: { players: true },
    });

    const pricesChanged =
      data.price !== undefined ||
      data.priceGoalkeeper !== undefined ||
      data.priceMonthly !== undefined ||
      data.goalkeepersExempt !== undefined;
    if (pricesChanged) {
      await this.recalculatePaymentStatuses(updated);
    }

    await this.promoteFromWaitlistIfPossible(peladaId);
    return this.getById(peladaId, userId);
  }

  /** Reaplica isencao/pendencia conforme os valores atuais (pagos e em confirmacao ficam intactos). */
  private async recalculatePaymentStatuses(pelada: any) {
    const updates = (pelada.players || [])
      .filter((p: any) => p.userId !== pelada.organizerId)
      .map((p: any) => ({
        id: p.id,
        current: p.paymentStatus,
        next: resolvePaymentStatus(p.paymentStatus, getPlayerUnitPrice(pelada, p)),
      }))
      .filter((u: any) => u.current !== u.next);

    for (const u of updates) {
      await prisma.peladaPlayer.update({
        where: { id: u.id },
        data: { paymentStatus: u.next },
      });
    }
  }

  async delete(peladaId: string, userId: string) {
    await this.ensureOrganizer(peladaId, userId);
    await prisma.pelada.delete({ where: { id: peladaId } });
    return { message: 'Peladinha cancelada com sucesso' };
  }

  async joinByCode(userId: string, inviteCode: string) {
    const normalizedCode = inviteCode.trim().toUpperCase();
    const pelada = await prisma.pelada.findUnique({
      where: { inviteCode: normalizedCode },
      select: { id: true, organizerId: true },
    });

    if (!pelada) {
      throw this.createHttpError('Codigo de convite nao encontrado', 404);
    }

    const existing = await prisma.peladaPlayer.findUnique({
      where: { peladaId_userId: { peladaId: pelada.id, userId } },
      select: { id: true },
    });

    if (!existing) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { position: true },
      });

      await prisma.peladaPlayer.create({
        data: {
          peladaId: pelada.id,
          userId,
          role: pelada.organizerId === userId ? 'ORGANIZER' : 'PLAYER',
          status: 'INVITED',
          isGoalkeeper: false,
          position: user?.position ?? null,
          paymentStatus: 'PENDING',
        },
      });
    }

    return this.getById(pelada.id, userId);
  }

  async rsvp(peladaId: string, userId: string, input: RsvpInput) {
    const pelada = await this.ensurePeladaExists(peladaId);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, position: true },
    });

    if (!user) {
      throw this.createHttpError('Usuario nao encontrado', 404);
    }

    const existing = await prisma.peladaPlayer.findUnique({
      where: { peladaId_userId: { peladaId, userId } },
    });

    const isOwner = pelada.organizerId === userId;
    const role = isOwner ? 'ORGANIZER' : existing?.role || 'PLAYER';

    if (input.status === 'DECLINED') {
      const hoursRemaining =
        (new Date(pelada.dateTime).getTime() - Date.now()) / 3600000;
      const isLateCancel =
        existing?.status === 'CONFIRMED' &&
        hoursRemaining > 0 &&
        hoursRemaining < pelada.cancelDeadlineHours;

      if (existing) {
        await prisma.peladaPlayer.update({
          where: { id: existing.id },
          data: {
            status: 'DECLINED',
            attendanceStatus: isLateCancel ? 'NO_SHOW' : 'PENDING',
          },
        });
      } else {
        await prisma.peladaPlayer.create({
          data: {
            peladaId,
            userId,
            role,
            status: 'DECLINED',
            isGoalkeeper: Boolean(input.isGoalkeeper),
            position: input.position ?? user.position,
            paymentStatus: 'EXEMPT',
          },
        });
      }

      await this.promoteFromWaitlistIfPossible(peladaId);
      return this.getById(peladaId, userId);
    }

    // status === 'CONFIRMED'
    const isGoalkeeper = Boolean(input.isGoalkeeper);
    const position =
      input.position !== undefined
        ? input.position
        : existing?.position ?? user.position;

    const isMensalista = isOwner || existing?.memberType === 'MENSALISTA';
    const metrics = this.computeFieldSlotMetrics(pelada, pelada.players, userId);

    let finalStatus = 'CONFIRMED';
    if (!isOwner && metrics.maxPlayers !== null) {
      if (isMensalista) {
        if (metrics.confirmedTotalCount >= metrics.maxPlayers) {
          finalStatus = 'WAITLIST';
        }
      } else {
        const avulsoLimitReached =
          metrics.avulsoSlotsLimit !== null &&
          metrics.confirmedAvulsosCount >= metrics.avulsoSlotsLimit;
        if (metrics.confirmedTotalCount >= metrics.maxPlayers || avulsoLimitReached) {
          finalStatus = 'WAITLIST';
        }
      }
    }

    const paymentStatus = resolvePaymentStatus(
      existing?.paymentStatus,
      getPlayerUnitPrice(pelada, { isGoalkeeper, memberType: existing?.memberType })
    );

    if (existing) {
      await prisma.peladaPlayer.update({
        where: { id: existing.id },
        data: {
          role,
          status: finalStatus,
          isGoalkeeper,
          position,
          paymentStatus,
          attendanceStatus: existing.attendanceStatus === 'NO_SHOW' ? 'PENDING' : existing.attendanceStatus,
          // quem acabou de responder entra pela ordem de chegada
          ...(existing.status !== 'CONFIRMED' && existing.status !== 'WAITLIST' ? { joinedAt: new Date() } : {}),
        },
      });
    } else {
      await prisma.peladaPlayer.create({
        data: {
          peladaId,
          userId,
          role,
          status: finalStatus,
          isGoalkeeper,
          position,
          paymentStatus,
        },
      });
    }

    if (isGoalkeeper) {
      await this.promoteFromWaitlistIfPossible(peladaId);
    }

    return this.getById(peladaId, userId);
  }

  async addGuest(peladaId: string, actorUserId: string, input: AddGuestInput) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);

    const isGoalkeeper = Boolean(input.isGoalkeeper);
    const metrics = this.computeFieldSlotMetrics(pelada, pelada.players);
    const avulsoLimitReached =
      metrics.avulsoSlotsLimit !== null &&
      metrics.confirmedAvulsosCount >= metrics.avulsoSlotsLimit;

    const status =
      metrics.maxPlayers !== null &&
      (metrics.confirmedTotalCount >= metrics.maxPlayers || avulsoLimitReached)
        ? 'WAITLIST'
        : 'CONFIRMED';

    const paymentStatus = resolvePaymentStatus(
      null,
      getPlayerUnitPrice(pelada, { isGoalkeeper, memberType: 'DIARISTA' })
    );

    await prisma.peladaPlayer.create({
      data: {
        peladaId,
        guestName: input.guestName.trim(),
        role: 'PLAYER',
        status,
        isGoalkeeper,
        position: input.position || (isGoalkeeper ? 'Goleiro' : null),
        paymentStatus,
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  async removePlayer(peladaId: string, actorUserId: string, playerRecordId: string) {
    const pelada = await this.ensurePeladaExists(peladaId);
    const record = await prisma.peladaPlayer.findUnique({
      where: { id: playerRecordId },
    });

    if (!record || record.peladaId !== peladaId) {
      throw this.createHttpError('Participante nao encontrado nesta pelada', 404);
    }

    const isSelf = record.userId === actorUserId;
    if (!isSelf) {
      await this.ensureCanManage(peladaId, actorUserId);
    }

    if (record.userId === pelada.organizerId && !isSelf) {
      throw this.createHttpError('Nao e possivel remover o organizador principal', 403);
    }

    await prisma.peladaPlayer.delete({ where: { id: playerRecordId } });
    await this.promoteFromWaitlistIfPossible(peladaId);

    return this.getById(peladaId, actorUserId);
  }

  async updatePlayerRole(
    peladaId: string,
    organizerId: string,
    playerRecordId: string,
    role: 'CO_ORGANIZER' | 'PLAYER'
  ) {
    const pelada = await this.ensureOrganizer(peladaId, organizerId);
    const record = await prisma.peladaPlayer.findUnique({
      where: { id: playerRecordId },
    });

    if (!record || record.peladaId !== peladaId) {
      throw this.createHttpError('Participante nao encontrado nesta pelada', 404);
    }

    if (!record.userId) {
      throw this.createHttpError('Convidados avulsos nao podem ser promovidos a co-organizador', 400);
    }

    if (record.userId === pelada.organizerId) {
      throw this.createHttpError('O organizador principal nao pode ter seu papel alterado', 400);
    }

    await prisma.peladaPlayer.update({
      where: { id: playerRecordId },
      data: { role },
    });

    return this.getById(peladaId, organizerId);
  }

  async updatePaymentStatus(
    peladaId: string,
    actorUserId: string,
    playerRecordId: string,
    paymentStatus: 'PENDING' | 'WAITING_CONFIRMATION' | 'PAID' | 'EXEMPT'
  ) {
    const pelada = await this.ensurePeladaExists(peladaId);
    const record = await prisma.peladaPlayer.findUnique({
      where: { id: playerRecordId },
    });

    if (!record || record.peladaId !== peladaId) {
      throw this.createHttpError('Participante nao encontrado nesta pelada', 404);
    }

    const actorMember = pelada.players.find((p) => p.userId === actorUserId);
    const isManager =
      pelada.organizerId === actorUserId ||
      actorMember?.role === 'ORGANIZER' ||
      actorMember?.role === 'CO_ORGANIZER';

    if (!isManager) {
      if (record.userId !== actorUserId) {
        throw this.createHttpError('Sem permissao para alterar pagamento de outro jogador', 403);
      }
      if (paymentStatus !== 'WAITING_CONFIRMATION' && paymentStatus !== 'PENDING') {
        throw this.createHttpError('Apenas o organizador pode aprovar ou isentar pagamentos', 403);
      }
    }

    await prisma.peladaPlayer.update({
      where: { id: playerRecordId },
      data: { paymentStatus },
    });

    if (paymentStatus === 'PAID' && isManager && record.userId && record.userId !== actorUserId) {
      await notificationService.notify([record.userId], {
        type: 'PAYMENT_CONFIRMED',
        title: 'Pix confirmado',
        body: `${pelada.title}: o organizador confirmou que recebeu o seu pagamento.`,
        peladaId,
      });
    }
    if (paymentStatus === 'WAITING_CONFIRMATION' && !isManager) {
      const actor = await prisma.user.findUnique({ where: { id: actorUserId }, select: { name: true } });
      await notificationService.notify(
        await this.managerUserIds(peladaId),
        {
          type: 'PAYMENT_REPORTED',
          title: 'Pix para confirmar',
          body: `${actor?.name || 'Um jogador'} avisou que fez o Pix da ${pelada.title}. Confira e confirme no Caixa.`,
          peladaId,
        },
        { excludeUserId: actorUserId }
      );
    }

    return this.getById(peladaId, actorUserId);
  }

  async updateStats(
    peladaId: string,
    actorUserId: string,
    playerRecordId: string,
    stats: UpdateStatsInput
  ) {
    await this.ensureCanManage(peladaId, actorUserId);
    const record = await prisma.peladaPlayer.findUnique({
      where: { id: playerRecordId },
    });

    if (!record || record.peladaId !== peladaId) {
      throw this.createHttpError('Participante nao encontrado nesta pelada', 404);
    }

    await prisma.peladaPlayer.update({
      where: { id: playerRecordId },
      data: {
        goals: stats.goals,
        assists: stats.assists,
        ...(stats.ownGoals !== undefined && { ownGoals: stats.ownGoals }),
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  /** Chave do estado de jogo (times, fila, lances) para saber se algo mudou depois de encerrar a partida */
  private envelopeStateKey(envelope: StoredTeamsEnvelope): string {
    return JSON.stringify({
      teams: envelope.teams.map((t) => [t.name, t.players.map((p) => p.id)]),
      queue: envelope.waitingQueue.map((p) => p.id),
      pool: envelope.lastLoserPool.map((p) => p.id),
      events: envelope.liveMatch?.events?.length || 0,
    });
  }

  private toDrawnPlayer(p: any): DrawnTeamPlayer {
    const pos = p.position || p.user?.position || null;
    const isGk =
      Boolean(p.isGoalkeeper) ||
      (pos ? normalizeText(pos).includes('goleir') : false);
    return {
      id: p.id,
      name: p.user?.name || p.guestName || 'Convidado',
      position: pos,
      isGoalkeeper: isGk,
    };
  }

  async updateGameConfig(
    peladaId: string,
    actorUserId: string,
    input: UpdateGameConfigInput
  ) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);

    const nextConfig: PeladaGameConfig = {
      ...envelope.config,
      ...(input.matchDurationMinutes !== undefined && {
        matchDurationMinutes: input.matchDurationMinutes,
      }),
      ...(input.playersPerTeam !== undefined && {
        playersPerTeam: input.playersPerTeam,
      }),
      ...(input.gameMode !== undefined && { gameMode: input.gameMode }),
      ...(input.drawMode !== undefined && { drawMode: input.drawMode }),
      ...(input.fixedTeamsCount !== undefined && {
        fixedTeamsCount: input.fixedTeamsCount,
      }),
      ...(input.teamNames !== undefined && input.teamNames.length >= 2 && {
        teamNames: input.teamNames.map((n, i) => n.trim() || `Time ${i + 1}`),
      }),
      ...(input.maxConsecutiveWins !== undefined && {
        maxConsecutiveWins: input.maxConsecutiveWins,
      }),
      ...(input.maxMensalistas !== undefined && {
        maxMensalistas: input.maxMensalistas,
      }),
      ...(input.mensalistasLimitMode !== undefined && {
        mensalistasLimitMode: input.mensalistasLimitMode,
      }),
      ...(input.automation !== undefined && {
        automation: normalizeAutomation({ ...envelope.config.automation, ...input.automation }),
      }),
    };

    // Foto e cor acompanham o time quando ele e renomeado (mesma posicao na lista)
    const prevNames = envelope.config.teamNames || [];
    const photos = { ...(envelope.config.teamPhotos || {}) };
    const teamColors = { ...(envelope.config.teamColors || {}) };
    nextConfig.teamNames.forEach((name, i) => {
      const prev = prevNames[i];
      if (prev && prev !== name) {
        if (photos[prev] && !photos[name]) photos[name] = photos[prev];
        if (teamColors[prev] && !teamColors[name]) teamColors[name] = teamColors[prev];
      }
    });
    if (input.teamColors) {
      for (const [name, color] of Object.entries(input.teamColors)) {
        if (color) teamColors[name] = color;
        else delete teamColors[name];
      }
    }
    nextConfig.teamPhotos = photos;
    nextConfig.teamColors = teamColors;

    const minNamesNeeded =
      nextConfig.gameMode === 'FIXED_TEAMS'
        ? Math.max(2, nextConfig.fixedTeamsCount)
        : 2;
    while (nextConfig.teamNames.length < minNamesNeeded) {
      nextConfig.teamNames.push(`Time ${nextConfig.teamNames.length + 1}`);
    }

    envelope.config = nextConfig;

    await prisma.pelada.update({
      where: { id: peladaId },
      data: {
        playersPerTeam: nextConfig.playersPerTeam,
        teamsJson: JSON.stringify(envelope),
      },
    });

    if (input.maxMensalistas !== undefined || input.mensalistasLimitMode !== undefined) {
      await this.promoteFromWaitlistIfPossible(peladaId);
    }

    return this.getById(peladaId, actorUserId);
  }

  async batchCheckin(
    peladaId: string,
    actorUserId: string,
    input: BatchCheckinInput
  ) {
    await this.ensureCanManage(peladaId, actorUserId);

    await prisma.peladaPlayer.updateMany({
      where: {
        peladaId,
        status: 'CONFIRMED',
        ...(input.playerIds && input.playerIds.length > 0
          ? { id: { in: input.playerIds } }
          : {}),
      },
      data: {
        attendanceStatus: input.attendanceStatus,
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  async updateCheckin(
    peladaId: string,
    actorUserId: string,
    playerRecordId: string,
    data: UpdateCheckinInput
  ) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const record = await prisma.peladaPlayer.findUnique({
      where: { id: playerRecordId },
      include: {
        user: { select: { name: true, position: true } },
      },
    });

    if (!record || record.peladaId !== peladaId) {
      throw this.createHttpError('Participante nao encontrado nesta pelada', 404);
    }

    if (data.memberType === 'MENSALISTA' && !record.userId) {
      throw this.createHttpError('Convidados avulsos nao podem ser definidos como mensalistas', 400);
    }

    if (data.memberType === 'MENSALISTA' && record.memberType !== 'MENSALISTA') {
      const envelope = this.parseTeamsEnvelope(pelada);
      const isManualMode = envelope.config.mensalistasLimitMode !== 'AUTO';
      const maxMensalistas = Math.max(0, envelope.config.maxMensalistas || 0);
      if (isManualMode && maxMensalistas > 0) {
        const currentMensalistasCount = pelada.players.filter(
          (p) => p.memberType === 'MENSALISTA' && p.id !== playerRecordId
        ).length;
        if (currentMensalistasCount >= maxMensalistas) {
          throw this.createHttpError(
            `Limite de ${maxMensalistas} mensalistas atingido. Aumente o limite nas configuracoes, mude para o modo automatico ou altere outro mensalista para avulso.`,
            400
          );
        }
      }
    }

    await prisma.peladaPlayer.update({
      where: { id: playerRecordId },
      data: {
        ...(data.attendanceStatus !== undefined && { attendanceStatus: data.attendanceStatus }),
        // disse que nao ia mas apareceu: volta para os confirmados
        ...(data.attendanceStatus === 'PRESENT' && record.status !== 'CONFIRMED' && { status: 'CONFIRMED' }),
        ...(data.memberType !== undefined && {
          memberType: data.memberType,
          // mensalista e avulso podem ter valores diferentes
          ...(record.userId !== pelada.organizerId && {
            paymentStatus: resolvePaymentStatus(
              record.paymentStatus,
              getPlayerUnitPrice(pelada, {
                isGoalkeeper: record.isGoalkeeper,
                memberType: data.memberType,
              })
            ),
          }),
        }),
      },
    });

    if (data.memberType !== undefined) {
      await this.promoteFromWaitlistIfPossible(peladaId);
    }

    // If pelada is IN_PROGRESS and teams are already drawn, dynamically handle latecomers / injuries
    if (pelada.status === 'IN_PROGRESS' && data.attendanceStatus !== undefined) {
      const envelope = this.parseTeamsEnvelope(pelada);
      if (envelope.teams.length > 0) {
        const playerObj = this.toDrawnPlayer(record);
        let changedEnvelope = false;

        if (data.attendanceStatus === 'INJURED' || data.attendanceStatus === 'PENDING') {
          const prevQueueLen = envelope.waitingQueue.length;
          const prevPoolLen = envelope.lastLoserPool.length;
          envelope.waitingQueue = envelope.waitingQueue.filter((p) => p.id !== playerRecordId);
          envelope.lastLoserPool = envelope.lastLoserPool.filter((p) => p.id !== playerRecordId);
          if (
            envelope.waitingQueue.length !== prevQueueLen ||
            envelope.lastLoserPool.length !== prevPoolLen
          ) {
            changedEnvelope = true;
          }

          for (const team of envelope.teams) {
            const idx = team.players.findIndex((p) => p.id === playerRecordId);
            if (idx !== -1) {
              const removedPlayer = team.players[idx];
              team.players.splice(idx, 1);
              changedEnvelope = true;

              const queueSubIdx = envelope.waitingQueue.findIndex(
                (p) => p.isGoalkeeper === removedPlayer.isGoalkeeper
              );
              const fallbackQueueIdx =
                queueSubIdx !== -1
                  ? queueSubIdx
                  : envelope.waitingQueue.findIndex((p) => !p.isGoalkeeper);

              if (fallbackQueueIdx !== -1) {
                const [sub] = envelope.waitingQueue.splice(fallbackQueueIdx, 1);
                team.players.push(sub);
                envelope.lastRotation = null;
                envelope.lastRotationSummary = `${removedPlayer.name} saiu (${
                  data.attendanceStatus === 'INJURED' ? 'machucado' : 'ausente'
                }). ${sub.name} entrou da fila no ${team.name}.`;
              } else if (envelope.lastLoserPool.length > 0) {
                const poolIdx = envelope.lastLoserPool.findIndex(
                  (p) => p.isGoalkeeper === removedPlayer.isGoalkeeper
                );
                const pickIdx = poolIdx !== -1 ? poolIdx : 0;
                const [sub] = envelope.lastLoserPool.splice(pickIdx, 1);
                team.players.push(sub);
                envelope.lastRotation = null;
                envelope.lastRotationSummary = `${removedPlayer.name} saiu (${
                  data.attendanceStatus === 'INJURED' ? 'machucado' : 'ausente'
                }). ${sub.name} entrou no ${team.name}.`;
              } else {
                envelope.lastRotation = null;
                envelope.lastRotationSummary = `${removedPlayer.name} saiu de ${team.name}.`;
              }
            }
          }
        } else if (data.attendanceStatus === 'PRESENT') {
          const alreadyInTeams = envelope.teams.some((t) =>
            t.players.some((p) => p.id === playerRecordId)
          );
          const alreadyInQueue = envelope.waitingQueue.some((p) => p.id === playerRecordId);
          const alreadyInPool = envelope.lastLoserPool.some((p) => p.id === playerRecordId);

          if (!alreadyInTeams && !alreadyInQueue && !alreadyInPool) {
            envelope.waitingQueue.push(playerObj);
            envelope.lastRotation = null;
            envelope.lastRotationSummary = `${playerObj.name} chegou e entrou no final da fila de próximos.`;
            changedEnvelope = true;
          }
        }

        if (changedEnvelope) {
          await prisma.pelada.update({
            where: { id: peladaId },
            data: { teamsJson: JSON.stringify(envelope) },
          });
        }
      }
    }

    return this.getById(peladaId, actorUserId);
  }

  async recordMatch(
    peladaId: string,
    actorUserId: string,
    data: RecordMatchInput
  ) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);

    const envelope = this.parseTeamsEnvelope(pelada);
    const undoSnapshot = JSON.parse(JSON.stringify({ ...envelope, lastMatchUndo: null }));
    delete undoSnapshot.lastMatchUndo;
    let undoWinIds: string[] = [];
    const teams = envelope.teams;
    const matches = this.safeJsonParse<MatchRecord[]>(pelada.matchesJson, []);
    const maxWins = envelope.config.maxConsecutiveWins || 0;

    // Se a sumula ao vivo e destes dois times, o placar oficial e o dos gols lancados.
    const live = this.resolveLiveMatch(envelope);
    let liveEvents: LiveGoalEvent[] | undefined;
    if (live && live.events.length > 0) {
      if (live.teamAName === data.teamAName && live.teamBName === data.teamBName) {
        const s = computeLiveScore(live);
        data = { ...data, scoreA: s.scoreA, scoreB: s.scoreB };
        liveEvents = live.events;
      } else if (live.teamAName === data.teamBName && live.teamBName === data.teamAName) {
        const s = computeLiveScore(live);
        data = { ...data, scoreA: s.scoreB, scoreB: s.scoreA };
        liveEvents = live.events;
      }
    }

    const winner =
      data.scoreA > data.scoreB
        ? data.teamAName
        : data.scoreB > data.scoreA
        ? data.teamBName
        : 'EMPATE';

    let winnerHitLimit = false;

    if (winner !== 'EMPATE') {
      const winningTeam = teams.find((t) => t.name === winner);
      if (winningTeam && winningTeam.players.length > 0) {
        const winningIds = winningTeam.players.map((p) => p.id);
        undoWinIds = winningIds;
        await prisma.peladaPlayer.updateMany({
          where: { id: { in: winningIds }, peladaId },
          data: { wins: { increment: 1 } },
        });

        winningTeam.consecutiveWins = (winningTeam.consecutiveWins || 0) + 1;
        if (maxWins > 0 && winningTeam.consecutiveWins >= maxWins) {
          winnerHitLimit = true;
        }
      }

      const losingTeamObj = teams.find(
        (t) => (t.name === data.teamAName || t.name === data.teamBName) && t.name !== winner
      );
      if (losingTeamObj) {
        losingTeamObj.consecutiveWins = 0;
      }
    } else {
      const teamAObj = teams.find((t) => t.name === data.teamAName);
      const teamBObj = teams.find((t) => t.name === data.teamBName);
      if (teamAObj) teamAObj.consecutiveWins = 0;
      if (teamBObj) teamBObj.consecutiveWins = 0;
    }

    const rosterA = teams.find((t) => t.name === data.teamAName);
    const rosterB = teams.find((t) => t.name === data.teamBName);
    // quem jogou parte da partida (entrou ou saiu) tambem conta
    const liveSeen = live && [live.teamAName, live.teamBName].includes(data.teamAName) ? live.seen || {} : {};
    const withSeen = (ids: string[], name: string) => Array.from(new Set([...ids, ...(liveSeen[name] || [])]));
    const inGoal = [...(rosterA?.players || []), ...(rosterB?.players || [])]
      .filter((p) => p.isGoalkeeper || p.improvisedGoalkeeper)
      .map((p) => p.id);
    const newMatch: MatchRecord = {
      id: String(Date.now()),
      teamAName: data.teamAName,
      teamBName: data.teamBName,
      scoreA: data.scoreA,
      scoreB: data.scoreB,
      winner,
      finishedAt: new Date().toISOString(),
      ...(liveEvents ? { events: liveEvents } : {}),
      ...(rosterA && rosterB
        ? {
          teamAPlayerIds: withSeen(rosterA.players.map((p) => p.id), data.teamAName),
          teamBPlayerIds: withSeen(rosterB.players.map((p) => p.id), data.teamBName),
          goalkeeperIds: inGoal,
        }
        : {}),
    };

    matches.push(newMatch);

    const beforeRotation = JSON.parse(
      JSON.stringify({
        teams: envelope.teams,
        waitingQueue: envelope.waitingQueue,
        lastLoserPool: envelope.lastLoserPool,
      })
    );
    const summaryBefore = envelope.lastRotationSummary;

    // Winner stays + waiting queue + random draw from previous loser pool (supports 'AMBOS' on tie)
    if (
      envelope.config.gameMode === 'WINNER_STAYS_QUEUE' &&
      teams.length >= 2 &&
      (envelope.waitingQueue.length > 0 || envelope.lastLoserPool.length > 0)
    ) {
      const perTeam = envelope.config.playersPerTeam || pelada.playersPerTeam || 5;
      const waitingLine = envelope.waitingQueue.filter((p) => !p.isGoalkeeper);
      const waitingGks = envelope.waitingQueue.filter((p) => p.isGoalkeeper);
      const lastLoserLine = envelope.lastLoserPool.filter((p) => !p.isGoalkeeper);
      const lastLoserGks = envelope.lastLoserPool.filter((p) => p.isGoalkeeper);

      if (winner === 'EMPATE' && data.leavingTeamName === 'AMBOS') {
        const team0 = teams[0];
        const team1 = teams[1];
        const team0Line = team0.players.filter((p) => !p.isGoalkeeper);
        const team1Line = team1.players.filter((p) => !p.isGoalkeeper);
        const bothTieLine = [...team0Line, ...team1Line];
        const bothTieGks = [
          ...team0.players.filter((p) => p.isGoalkeeper),
          ...team1.players.filter((p) => p.isGoalkeeper),
        ];

        const totalNeeded = perTeam * 2;
        const takenFromQueue = waitingLine.slice(0, totalNeeded);
        const remainingQueue = waitingLine.slice(totalNeeded);
        const combinedNextLine: DrawnTeamPlayer[] = [...takenFromQueue];
        const drawnFromPool: DrawnTeamPlayer[] = [];
        let newWaitingLine: DrawnTeamPlayer[] = [...remainingQueue];
        let newLastLoserLine: DrawnTeamPlayer[] = [];

        if (combinedNextLine.length < totalNeeded) {
          const need1 = totalNeeded - combinedNextLine.length;
          if (lastLoserLine.length > 0) {
            const shuffledLast = shuffleArray(lastLoserLine);
            const pickLast = shuffledLast.slice(0, need1);
            const leftLast = shuffledLast.slice(need1);
            combinedNextLine.push(...pickLast);
            drawnFromPool.push(...pickLast);
            newWaitingLine.push(...leftLast);
          }

          if (combinedNextLine.length < totalNeeded) {
            const need2 = totalNeeded - combinedNextLine.length;
            const shuffledTie = shuffleArray(bothTieLine);
            const pickTie = shuffledTie.slice(0, need2);
            const leftTie = shuffledTie.slice(need2);
            combinedNextLine.push(...pickTie);
            drawnFromPool.push(...pickTie);
            newWaitingLine.push(...leftTie);
            newLastLoserLine = [];
          } else {
            newLastLoserLine = bothTieLine;
          }
        } else {
          newWaitingLine = [...remainingQueue, ...lastLoserLine];
          newLastLoserLine = bothTieLine;
        }

        const nextLine0 = combinedNextLine.filter((_, idx) => idx % 2 === 0);
        const nextLine1 = combinedNextLine.filter((_, idx) => idx % 2 === 1);

        const allOutGks = [...waitingGks, ...lastLoserGks];
        let gk0: DrawnTeamPlayer[] = [];
        let gk1: DrawnTeamPlayer[] = [];
        let newOutGks: DrawnTeamPlayer[] = [];

        if (allOutGks.length >= 2) {
          gk0 = [allOutGks[0]];
          gk1 = [allOutGks[1]];
          newOutGks = [...allOutGks.slice(2), ...bothTieGks];
        } else if (allOutGks.length === 1) {
          gk0 = [allOutGks[0]];
          gk1 = bothTieGks.slice(0, 1);
          newOutGks = bothTieGks.slice(1);
        } else {
          gk0 = bothTieGks[0] ? [bothTieGks[0]] : [];
          gk1 = bothTieGks[1] ? [bothTieGks[1]] : [];
          newOutGks = bothTieGks.slice(2);
        }

        envelope.teams = [
          { name: team0.name, players: [...gk0, ...nextLine0], consecutiveWins: 0 },
          { name: team1.name, players: [...gk1, ...nextLine1], consecutiveWins: 0 },
        ];
        envelope.waitingQueue = [...newWaitingLine, ...newOutGks];
        envelope.lastLoserPool = newLastLoserLine;

        const parts: string[] = [];
        if (takenFromQueue.length > 0) {
          parts.push(`Da fila (${takenFromQueue.length}): ${takenFromQueue.map((p) => p.name).join(', ')}`);
        }
        if (drawnFromPool.length > 0) {
          parts.push(`Sorteados para completar (${drawnFromPool.length}): ${drawnFromPool.map((p) => p.name).join(', ')}`);
        }
        envelope.lastRotationSummary = `Empate: saíram ambos os times! Novos ${team0.name} e ${team1.name} em quadra — ${parts.join(' • ')}.`;
      } else {
        let leavingIdx = -1;
        if (winnerHitLimit) {
          // Winning team reached max consecutive wins limit: rotates out!
          leavingIdx = teams.findIndex((t) => t.name === winner);
        } else if (winner !== 'EMPATE') {
          leavingIdx = teams.findIndex(
            (t) =>
              (t.name === data.teamAName || t.name === data.teamBName) &&
              t.name !== winner
          );
        } else if (data.leavingTeamName) {
          leavingIdx = teams.findIndex((t) => t.name === data.leavingTeamName);
        }
        if (leavingIdx === -1) {
          leavingIdx = 1;
        }

        const stayingIdx = leavingIdx === 0 ? 1 : 0;
        const stayingTeam = teams[stayingIdx];
        const losingTeam = teams[leavingIdx];
        losingTeam.consecutiveWins = 0;

        if (winnerHitLimit) {
          // Limite de vitorias seguidas: o time inteiro sai e entram os de fora NA ORDEM
          // (sem sorteio). So sorteia quem fica se os de fora nao completam um time.
          const rotation = rotateWinnerAtLimit({
            leavingTeamPlayers: losingTeam.players,
            waitingQueue: envelope.waitingQueue,
            lastLoserPool: envelope.lastLoserPool,
            perTeam,
          });

          const incomingTeam: DrawnTeam = {
            name: losingTeam.name,
            players: rotation.incomingTeamPlayers,
            consecutiveWins: 0,
          };
          envelope.teams =
            stayingIdx === 0 ? [stayingTeam, incomingTeam] : [incomingTeam, stayingTeam];
          envelope.waitingQueue = rotation.waitingQueue;
          envelope.lastLoserPool = rotation.lastLoserPool;

          const names = (list: DrawnTeamPlayer[]) => list.map((p) => p.name).join(', ');
          const parts: string[] = [];
          if (rotation.enteredFromOutside.length > 0) {
            parts.push(`Entraram (${rotation.enteredFromOutside.length}): ${names(rotation.enteredFromOutside)}`);
          }
          if (rotation.keptFromLeavingTeam.length > 0) {
            parts.push(
              `Faltou gente de fora, sorteados para continuar (${rotation.keptFromLeavingTeam.length}): ${names(rotation.keptFromLeavingTeam)}`
            );
          }
          if (rotation.incomingGoalkeeper) {
            parts.push(`Goleiro: ${rotation.incomingGoalkeeper.name}`);
          } else if (rotation.goalkeeperStayed) {
            parts.push(`Goleiro ${rotation.goalkeeperStayed.name} continua (sem outro goleiro fora)`);
          }
          envelope.lastRotationSummary = `${losingTeam.name} atingiu o limite de ${maxWins} ${
            maxWins === 1 ? 'vitória' : 'vitórias'
          } seguidas e saiu. ${stayingTeam.name} permanece. ${parts.join(' • ')}.`;
        } else {
        const losingTeamLine = losingTeam.players.filter((p) => !p.isGoalkeeper);
        const losingTeamGks = losingTeam.players.filter((p) => p.isGoalkeeper);

        const takenFromQueue = waitingLine.slice(0, perTeam);
        const remainingQueue = waitingLine.slice(perTeam);
        const nextLine: DrawnTeamPlayer[] = [...takenFromQueue];
        let drawnFromLoser: DrawnTeamPlayer[] = [];
        let newWaitingLine: DrawnTeamPlayer[] = [];
        let newLastLoserLine: DrawnTeamPlayer[] = [];

        if (takenFromQueue.length < perTeam) {
          const needed = perTeam - takenFromQueue.length;
          if (lastLoserLine.length > 0) {
            const shuffledLastLoser = shuffleArray(lastLoserLine);
            drawnFromLoser = shuffledLastLoser.slice(0, needed);
            const notDrawnFromLastLoser = shuffledLastLoser.slice(needed);
            nextLine.push(...drawnFromLoser);
            newWaitingLine = [...remainingQueue, ...notDrawnFromLastLoser];
            newLastLoserLine = losingTeamLine;
          } else {
            const shuffledCurrentLoser = shuffleArray(losingTeamLine);
            drawnFromLoser = shuffledCurrentLoser.slice(0, needed);
            const notDrawnFromCurrentLoser = shuffledCurrentLoser.slice(needed);
            nextLine.push(...drawnFromLoser);
            newWaitingLine = notDrawnFromCurrentLoser;
            newLastLoserLine = [];
          }
        } else {
          newWaitingLine = [...remainingQueue, ...lastLoserLine];
          newLastLoserLine = losingTeamLine;
        }

        const allOutGks = [...waitingGks, ...lastLoserGks];
        let nextGks: DrawnTeamPlayer[] = [];
        let newOutGks: DrawnTeamPlayer[] = [];
        if (allOutGks.length > 0) {
          nextGks = [allOutGks[0]];
          newOutGks = [...allOutGks.slice(1), ...losingTeamGks];
        } else {
          nextGks = losingTeamGks.slice(0, 1);
        }

        const newChallengingTeam: DrawnTeam = {
          name: losingTeam.name,
          players: [...nextGks, ...nextLine],
          consecutiveWins: 0,
        };

        const nextTeams =
          stayingIdx === 0
            ? [stayingTeam, newChallengingTeam]
            : [newChallengingTeam, stayingTeam];

        envelope.teams = nextTeams;
        envelope.waitingQueue = [...newWaitingLine, ...newOutGks];
        envelope.lastLoserPool = newLastLoserLine;

        const parts: string[] = [];
        if (takenFromQueue.length > 0) {
          parts.push(
            `Da fila (${takenFromQueue.length}): ${takenFromQueue.map((p) => p.name).join(', ')}`
          );
        }
        if (drawnFromLoser.length > 0) {
          parts.push(
            `Sorteados do perdedor (${drawnFromLoser.length}): ${drawnFromLoser
              .map((p) => p.name)
              .join(', ')}`
          );
        }
        if (winner !== 'EMPATE') {
          envelope.lastRotationSummary = `${stayingTeam.name} venceu (${stayingTeam.consecutiveWins || 1}ª vitória seguida) e permanece. Entraram em ${newChallengingTeam.name} — ${parts.join(
            ' • '
          )}.`;
        } else {
          envelope.lastRotationSummary = `${stayingTeam.name} permaneceu após empate. Entraram em ${newChallengingTeam.name} — ${parts.join(
            ' • '
          )}.`;
        }
        }
      }
    } else if (winnerHitLimit) {
      envelope.lastRotationSummary = `${winner} atingiu o limite de ${maxWins} ${maxWins === 1 ? 'vitória' : 'vitórias'} seguidas!`;
    }

    assignImprovisedGoalkeepers(envelope);
    if (envelope.lastRotationSummary !== summaryBefore) {
      const headline = winnerHitLimit
        ? `${winner} atingiu o limite de ${maxWins} ${maxWins === 1 ? 'vitória' : 'vitórias'} seguidas e saiu`
        : winner === 'EMPATE'
          ? data.leavingTeamName === 'AMBOS'
            ? `Empate de ${data.scoreA} a ${data.scoreB}: saíram os dois times`
            : `Empate de ${data.scoreA} a ${data.scoreB}: ${data.leavingTeamName || 'um time'} saiu`
          : (() => {
            const winnerTeam = envelope.teams.find((t) => t.name === winner);
            const streak = winnerTeam?.consecutiveWins || 1;
            return `${winner} venceu ${Math.max(data.scoreA, data.scoreB)} a ${Math.min(data.scoreA, data.scoreB)} e fica (${streak}ª vitória seguida)`;
          })();
      envelope.lastRotation = buildRotationRecord(beforeRotation, envelope, headline);
    }

    envelope.liveMatch = this.pickNextMatchup(envelope, data.teamAName, data.teamBName, winner);

    envelope.lastMatchUndo = {
      matchId: newMatch.id,
      snapshot: undoSnapshot,
      matchesBefore: pelada.matchesJson ?? null,
      winIds: undoWinIds,
      afterKey: this.envelopeStateKey(envelope),
    };

    await prisma.pelada.update({
      where: { id: peladaId },
      data: {
        matchesJson: JSON.stringify(matches),
        teamsJson: JSON.stringify(envelope),
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  /** Define o proximo confronto da sumula ao vivo apos encerrar uma partida. */
  private pickNextMatchup(
    envelope: StoredTeamsEnvelope,
    playedA: string,
    playedB: string,
    winner: string
  ): LiveMatchState | null {
    const teams = envelope.teams;
    if (teams.length < 2) return null;
    if (envelope.config.gameMode !== 'FIXED_TEAMS' || teams.length === 2) {
      return newLiveMatch(teams[0].name, teams[1].name);
    }
    // Times fixos (3+): quem venceu fica e enfrenta o proximo time que nao jogou.
    const stays = winner !== 'EMPATE' ? winner : playedA;
    const order = teams.map((t) => t.name);
    const startIdx = Math.max(order.indexOf(playedA), order.indexOf(playedB));
    for (let i = 1; i <= order.length; i++) {
      const candidate = order[(startIdx + i) % order.length];
      if (candidate !== playedA && candidate !== playedB) {
        return newLiveMatch(stays, candidate);
      }
    }
    return newLiveMatch(playedA, playedB);
  }

  /**
   * Le-modifica-grava o envelope com controle otimista (evita perder um gol quando
   * dois organizadores lancam ao mesmo tempo).
   */
  private async mutateEnvelope(
    peladaId: string,
    actorUserId: string,
    mutate: (envelope: StoredTeamsEnvelope, pelada: any) => Promise<void> | void
  ) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const pelada = await this.ensureCanManage(peladaId, actorUserId);
      const envelope = this.parseTeamsEnvelope(pelada);
      await mutate(envelope, pelada);
      const result = await prisma.pelada.updateMany({
        where: { id: peladaId, updatedAt: pelada.updatedAt },
        data: { teamsJson: JSON.stringify(envelope), updatedAt: new Date() },
      });
      if (result.count === 1) return;
    }
    throw this.createHttpError('A súmula foi alterada por outra pessoa. Tente novamente.', 409);
  }

  private requireLiveMatch(envelope: StoredTeamsEnvelope, pelada: any): LiveMatchState {
    if (pelada.status !== 'IN_PROGRESS') {
      throw this.createHttpError('A súmula ao vivo só funciona com a pelada em andamento.', 400);
    }
    const live = this.resolveLiveMatch(envelope);
    if (!live) {
      throw this.createHttpError('Defina os times antes de lançar a súmula.', 400);
    }
    envelope.liveMatch = live;
    return live;
  }

  async getSyncVersion(peladaId: string) {
    const [pelada, agg] = await Promise.all([
      prisma.pelada.findUnique({
        where: { id: peladaId },
        select: { updatedAt: true, status: true },
      }),
      prisma.peladaPlayer.aggregate({
        where: { peladaId },
        _max: { updatedAt: true },
        _count: { _all: true },
      }),
    ]);
    if (!pelada) {
      throw this.createHttpError('Peladinha nao encontrada', 404);
    }
    return {
      syncVersion: this.buildSyncVersion(pelada.updatedAt, agg._max.updatedAt, agg._count._all),
      status: pelada.status,
      serverNow: Date.now(),
    };
  }

  async addLiveGoal(peladaId: string, actorUserId: string, input: LiveGoalInput) {
    let statsToApply: { scorerId: string | null; assistId: string | null; ownGoalId?: string | null } | null = null;

    await this.mutateEnvelope(peladaId, actorUserId, (envelope, pelada) => {
      const live = this.requireLiveMatch(envelope, pelada);
      if (input.teamName !== live.teamAName && input.teamName !== live.teamBName) {
        throw this.createHttpError('Esse time não está jogando a partida atual.', 400);
      }

      const findPlayer = (id?: string | null) =>
        id ? pelada.players.find((p: any) => p.id === id) || null : null;
      const scorer = findPlayer(input.scorerId);
      const assist = input.ownGoal ? null : findPlayer(input.assistId);
      if (input.scorerId && !scorer) {
        throw this.createHttpError('Autor do gol não encontrado nesta pelada.', 404);
      }
      if (assist && scorer && assist.id === scorer.id) {
        throw this.createHttpError('O autor do gol não pode dar a assistência para si mesmo.', 400);
      }

      const nameOf = (id: string | null) => {
        if (!id) return null;
        for (const t of envelope.teams) {
          const found = t.players.find((p) => p.id === id);
          if (found) return found.name;
        }
        return null;
      };
      const elapsed = getTimerElapsedMs(live.timer);
      const timerUsed = live.timer.running || live.timer.accumulatedMs > 0;

      live.events.push({
        id: crypto.randomUUID(),
        teamName: input.teamName,
        scorerId: scorer?.id || null,
        scorerName: scorer ? nameOf(scorer.id) || scorer.guestName || 'Jogador' : null,
        assistId: assist?.id || null,
        assistName: assist ? nameOf(assist.id) || assist.guestName || 'Jogador' : null,
        ownGoal: Boolean(input.ownGoal),
        minute: timerUsed ? Math.floor(elapsed / 60000) + 1 : null,
        createdAt: new Date().toISOString(),
      });

      statsToApply = {
        scorerId: input.ownGoal ? null : scorer?.id || null,
        assistId: assist?.id || null,
        ownGoalId: input.ownGoal ? scorer?.id || null : null,
      };
    });

    await this.applyGoalStats(statsToApply, 1);
    return this.getById(peladaId, actorUserId);
  }

  async removeLiveGoal(peladaId: string, actorUserId: string, eventId: string) {
    let statsToRevert: { scorerId: string | null; assistId: string | null; ownGoalId?: string | null } | null = null;

    await this.mutateEnvelope(peladaId, actorUserId, (envelope, pelada) => {
      const live = this.requireLiveMatch(envelope, pelada);
      const idx = live.events.findIndex((e) => e.id === eventId);
      if (idx === -1) {
        throw this.createHttpError('Lance não encontrado na súmula.', 404);
      }
      const [removed] = live.events.splice(idx, 1);
      statsToRevert = {
        scorerId: removed.ownGoal ? null : removed.scorerId,
        assistId: removed.assistId,
        ownGoalId: removed.ownGoal ? removed.scorerId : null,
      };
    });

    await this.applyGoalStats(statsToRevert, -1);
    return this.getById(peladaId, actorUserId);
  }

  private async applyGoalStats(
    stats: { scorerId: string | null; assistId: string | null; ownGoalId?: string | null } | null,
    delta: 1 | -1
  ) {
    if (!stats) return;
    const ops: Promise<unknown>[] = [];
    if (stats.ownGoalId) {
      ops.push(
        prisma.peladaPlayer.updateMany({
          where: { id: stats.ownGoalId, ...(delta < 0 && { ownGoals: { gt: 0 } }) },
          data: { ownGoals: { increment: delta } },
        })
      );
    }
    if (stats.scorerId) {
      ops.push(
        prisma.peladaPlayer.updateMany({
          where: { id: stats.scorerId, ...(delta < 0 && { goals: { gt: 0 } }) },
          data: { goals: { increment: delta } },
        })
      );
    }
    if (stats.assistId) {
      ops.push(
        prisma.peladaPlayer.updateMany({
          where: { id: stats.assistId, ...(delta < 0 && { assists: { gt: 0 } }) },
          data: { assists: { increment: delta } },
        })
      );
    }
    await Promise.all(ops);
  }

  async setLiveMatchup(peladaId: string, actorUserId: string, input: LiveMatchupInput) {
    await this.mutateEnvelope(peladaId, actorUserId, (envelope, pelada) => {
      const live = this.requireLiveMatch(envelope, pelada);
      const names = envelope.teams.map((t) => t.name);
      if (
        !names.includes(input.teamAName) ||
        !names.includes(input.teamBName) ||
        input.teamAName === input.teamBName
      ) {
        throw this.createHttpError('Escolha dois times diferentes que estão na pelada.', 400);
      }
      if (live.events.length > 0) {
        throw this.createHttpError(
          'Já há gols lançados nesta partida. Encerre a partida ou apague os gols antes de trocar os times.',
          400
        );
      }
      envelope.liveMatch = { ...live, teamAName: input.teamAName, teamBName: input.teamBName, seen: {} };
    });
    return this.getById(peladaId, actorUserId);
  }

  async controlLiveTimer(peladaId: string, actorUserId: string, input: LiveTimerInput) {
    await this.mutateEnvelope(peladaId, actorUserId, (envelope, pelada) => {
      const live = this.requireLiveMatch(envelope, pelada);
      const now = Date.now();
      if (input.action === 'START' && !live.timer.running) {
        live.timer = { ...live.timer, running: true, startedAt: now };
      } else if (input.action === 'PAUSE' && live.timer.running) {
        live.timer = {
          running: false,
          startedAt: null,
          accumulatedMs: getTimerElapsedMs(live.timer, now),
        };
      } else if (input.action === 'RESET') {
        live.timer = { running: false, startedAt: null, accumulatedMs: 0 };
      }
    });
    return this.getById(peladaId, actorUserId);
  }

  async setTeamPhoto(peladaId: string, actorUserId: string, input: TeamPhotoInput) {
    await this.mutateEnvelope(peladaId, actorUserId, (envelope) => {
      const photos = { ...(envelope.config.teamPhotos || {}) };
      if (input.photoUrl) {
        photos[input.teamName] = input.photoUrl;
      } else {
        delete photos[input.teamName];
      }
      envelope.config.teamPhotos = photos;
    });
    return this.getById(peladaId, actorUserId);
  }

  private async voteForAward(
    peladaId: string,
    voterUserId: string,
    targetPlayerId: string,
    field: 'votedMvpForId' | 'votedGoalkeeperForId',
    awardLabel: string
  ) {
    const pelada = await this.ensurePeladaExists(peladaId);
    const envelope = this.parseTeamsEnvelope(pelada);

    if (envelope.votingStatus === 'CLOSED') {
      throw this.createHttpError('A votação desta pelada já foi encerrada.', 400);
    }

    let voter = await prisma.peladaPlayer.findUnique({
      where: { peladaId_userId: { peladaId, userId: voterUserId } },
    });

    const isOwner = pelada.organizerId === voterUserId;

    if (!voter && isOwner) {
      voter = await prisma.peladaPlayer.create({
        data: {
          peladaId,
          userId: voterUserId,
          role: 'ORGANIZER',
          status: 'CONFIRMED',
          attendanceStatus: 'PRESENT',
          paymentStatus: !pelada.price || pelada.price <= 0 ? 'EXEMPT' : 'PAID',
        },
      });
    }

    if (!voter || (voter.status === 'DECLINED' && !isOwner)) {
      throw this.createHttpError(`Apenas participantes desta pelada podem votar no ${awardLabel}`, 403);
    }

    if (voter.attendanceStatus === 'NO_SHOW' && !isOwner) {
      throw this.createHttpError(`Apenas participantes que compareceram podem votar no ${awardLabel}`, 403);
    }

    const target = await prisma.peladaPlayer.findUnique({
      where: { id: targetPlayerId },
    });

    if (!target || target.peladaId !== peladaId || target.status !== 'CONFIRMED') {
      throw this.createHttpError('Jogador alvo nao encontrado entre os confirmados', 404);
    }

    if (target.id === voter.id) {
      throw this.createHttpError(`Não vale votar em você mesmo para ${awardLabel}.`, 400);
    }

    const pool = votingPool(
      await prisma.peladaPlayer.findMany({
        where: { peladaId },
        select: { id: true, status: true, attendanceStatus: true },
      })
    );
    const poolIds = new Set(pool.map((p) => p.id));
    if (!poolIds.has(target.id)) {
      throw this.createHttpError('Só dá para votar em quem foi a esta pelada.', 400);
    }
    if (!poolIds.has(voter.id) && !isOwner) {
      throw this.createHttpError(`Só quem foi a esta pelada vota no ${awardLabel}.`, 403);
    }

    await prisma.peladaPlayer.update({
      where: { id: voter.id },
      data: {
        [field]: targetPlayerId,
        ...(isOwner && voter.status !== 'CONFIRMED' && { status: 'CONFIRMED' }),
      },
    });

    // Auto-close voting when all eligible confirmed players have cast their MVP vote
    if (field === 'votedMvpForId') {
      const eligiblePlayers = votingPool(
        await prisma.peladaPlayer.findMany({
          where: { peladaId },
          select: { id: true, votedMvpForId: true, status: true, attendanceStatus: true },
        })
      );

      if (
        eligiblePlayers.length > 0 &&
        eligiblePlayers.every((p) => Boolean(p.votedMvpForId))
      ) {
        envelope.votingStatus = 'CLOSED';
        await prisma.pelada.update({
          where: { id: peladaId },
          data: { teamsJson: JSON.stringify(envelope) },
        });
      }
    }

    return this.getById(peladaId, voterUserId);
  }

  /** Salva a selecao da pelada montada pelo jogador (goleiro + jogadores de linha). */
  async voteLineup(
    peladaId: string,
    voterUserId: string,
    input: { goalkeeperId: string; lineIds: string[] }
  ) {
    const pelada: any = await this.ensurePeladaExists(peladaId);
    if (pelada.status !== 'FINISHED') {
      throw this.createHttpError('A seleção abre quando a pelada for encerrada.', 400);
    }
    const envelope = this.parseTeamsEnvelope(pelada);
    if (envelope.votingStatus === 'CLOSED') {
      throw this.createHttpError('A votação desta pelada já foi encerrada.', 400);
    }
    const voter = await prisma.peladaPlayer.findUnique({
      where: { peladaId_userId: { peladaId, userId: voterUserId } },
    });
    if (!voter || voter.status !== 'CONFIRMED' || voter.attendanceStatus === 'NO_SHOW') {
      throw this.createHttpError('Só quem jogou pode montar a seleção.', 403);
    }

    const size = lineupSizeFor(envelope.config.playersPerTeam || pelada.playersPerTeam);
    const lineIds = Array.from(new Set(input.lineIds));
    if (lineIds.length !== input.lineIds.length) throw this.createHttpError('Jogador repetido na seleção.', 400);
    if (lineIds.includes(input.goalkeeperId)) throw this.createHttpError('O goleiro não pode estar também na linha.', 400);
    if (input.goalkeeperId === voter.id || lineIds.includes(voter.id)) {
      throw this.createHttpError('Não vale se escalar na própria seleção.', 400);
    }

    const pool = votingPool(
      await prisma.peladaPlayer.findMany({
        where: { peladaId },
        select: { id: true, status: true, attendanceStatus: true },
      })
    );
    if (!pool.some((p) => p.id === voter.id)) {
      throw this.createHttpError('Só quem foi a esta pelada monta a seleção.', 403);
    }
    // quem vota nao entra na propria selecao
    const valid = new Set(pool.filter((p) => p.id !== voter.id).map((p) => p.id));
    const maxLine = Math.min(size, Math.max(0, valid.size - 1));
    if (lineIds.length < 1 || lineIds.length > size) {
      throw this.createHttpError(`Escolha de 1 a ${size} jogadores de linha.`, 400);
    }
    if (lineIds.length < maxLine) {
      throw this.createHttpError(`Complete a seleção: faltam ${maxLine - lineIds.length} jogadores de linha.`, 400);
    }
    if (!valid.has(input.goalkeeperId) || lineIds.some((id) => !valid.has(id))) {
      throw this.createHttpError('Só dá para escolher quem jogou esta pelada.', 400);
    }

    await prisma.peladaPlayer.update({
      where: { id: voter.id },
      data: { lineupVote: JSON.stringify({ goalkeeperId: input.goalkeeperId, lineIds }) },
    });
    return this.getById(peladaId, voterUserId);
  }

  async voteMvp(peladaId: string, voterUserId: string, targetPlayerId: string) {
    return this.voteForAward(peladaId, voterUserId, targetPlayerId, 'votedMvpForId', 'MVP da Pelada');
  }

  async voteGoalkeeper(peladaId: string, voterUserId: string, targetPlayerId: string) {
    return this.voteForAward(peladaId, voterUserId, targetPlayerId, 'votedGoalkeeperForId', 'Goleiro Paredao');
  }

  async updateVotingStatus(
    peladaId: string,
    actorUserId: string,
    votingStatus: PeladaVotingStatus
  ) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);
    const wasClosed = envelope.votingStatus === 'CLOSED';
    envelope.votingStatus = votingStatus;

    await prisma.pelada.update({
      where: { id: peladaId },
      data: { teamsJson: JSON.stringify(envelope) },
    });

    const result: any = await this.getById(peladaId, actorUserId);
    if (votingStatus === 'CLOSED' && !wasClosed) {
      await this.notifyMvpRevealed(peladaId, pelada.title, result?.mvpRanking?.[0]?.displayName, actorUserId);
    }
    return result;
  }

  private async notifyMvpRevealed(peladaId: string, title: string, mvpName?: string, excludeUserId?: string) {
    await notificationService.notify(
      await this.confirmedUserIds(peladaId),
      {
        type: 'MVP_REVEALED',
        title: mvpName ? `MVP: ${mvpName}` : 'Resultado do MVP',
        body: `${title}: a votação acabou. Veja o resumo do dia e a resenha.`,
        peladaId,
      },
      { excludeUserId }
    );
  }

  // ---------- automacoes ----------

  /**
   * Fecha a votacao se passou do prazo configurado. Usa "compare and swap" no teamsJson
   * para que duas telas abertas ao mesmo tempo nao fechem (e notifiquem) duas vezes.
   */
  private async closeVotingIfDue(pelada: any, now = new Date()): Promise<boolean> {
    if (pelada.status !== 'FINISHED') return false;
    const envelope = this.parseTeamsEnvelope(pelada);
    if (envelope.votingStatus === 'CLOSED') return false;
    const deadline = votingDeadline(
      envelope.config.automation?.closeVotingHours || 0,
      envelope.finishedAt,
      new Date(pelada.dateTime),
      pelada.durationHours
    );
    if (!deadline || deadline.getTime() > now.getTime()) return false;
    envelope.votingStatus = 'CLOSED';
    const swapped = await prisma.pelada.updateMany({
      where: { id: pelada.id, teamsJson: pelada.teamsJson },
      data: { teamsJson: JSON.stringify(envelope) },
    });
    if (swapped.count !== 1) return false;
    const voters = await prisma.peladaPlayer.findMany({
      where: { peladaId: pelada.id },
      include: { user: { select: { name: true } } },
    });
    const ranking = this.buildVoteRanking(
      voters.map((p: any) => ({ ...p, displayName: p.user?.name || p.guestName || 'Jogador' })),
      'votedMvpForId'
    );
    await this.notifyMvpRevealed(pelada.id, pelada.title, ranking[0]?.displayName);
    return true;
  }

  /**
   * Lembra no app quem confirmou e ainda nao pagou.
   * Manual (botao do organizador): no maximo 1 lembrete a cada 6 horas por pessoa.
   * Automatico (cron): 1 por dia, nos dias definidos em PAYMENT_REMINDER_DAYS.
   */
  async sendPaymentReminders(peladaId: string, actorUserId: string | null, now = new Date()) {
    const pelada = actorUserId
      ? await this.ensureCanManage(peladaId, actorUserId)
      : await prisma.pelada.findUnique({ where: { id: peladaId }, include: { players: true } });
    if (!pelada) return { sent: 0, skipped: 0, muted: 0, pending: 0 };
    const pending = (pelada as any).players.filter(
      (p: any) =>
        p.status === 'CONFIRMED' &&
        p.userId &&
        p.userId !== pelada.organizerId &&
        p.paymentStatus === 'PENDING' &&
        p.attendanceStatus !== 'NO_SHOW' &&
        getPlayerUnitPrice(pelada as any, p) > 0
    );
    const since = actorUserId
      ? new Date(now.getTime() - 6 * 60 * 60 * 1000)
      : new Date(now.getTime() - 20 * 60 * 60 * 1000);
    let sent = 0;
    let skipped = 0;
    let muted = 0;
    for (const p of pending) {
      if (await notificationService.sentSince(p.userId, 'PAYMENT_PENDING', peladaId, since)) {
        skipped++;
        continue;
      }
      const amount = getPlayerUnitPrice(pelada as any, p);
      const delivered = await notificationService.notify([p.userId], {
        type: 'PAYMENT_PENDING',
        title: `Falta o seu Pix da ${pelada.title}`,
        body: `R$ ${amount.toFixed(2).replace('.', ',')}. Toque para copiar o Pix e avisar que pagou.`,
        peladaId,
      });
      if (delivered.length > 0) sent++;
      else muted++;
    }
    return { sent, skipped, muted, pending: pending.length };
  }

  /**
   * Lembra quem ainda nao respondeu (status INVITED).
   * Manual: no maximo 1 a cada 6 horas por pessoa. Automatico: 1 por dia.
   */
  async sendRsvpReminders(peladaId: string, actorUserId: string | null, now = new Date()) {
    const pelada: any = actorUserId
      ? await this.ensureCanManage(peladaId, actorUserId)
      : await prisma.pelada.findUnique({ where: { id: peladaId }, include: { players: true } });
    if (!pelada || pelada.status !== 'OPEN') return { sent: 0, skipped: 0, muted: 0, pending: 0 };
    const pending = pelada.players.filter((p: any) => p.status === 'INVITED' && p.userId);
    const since = new Date(now.getTime() - (actorUserId ? 6 : 20) * 60 * 60 * 1000);
    const local = new Date(new Date(pelada.dateTime).getTime() - 3 * 60 * 60 * 1000);
    const when = `${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][local.getUTCDay()]} às ${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
    let sent = 0;
    let skipped = 0;
    let muted = 0;
    for (const p of pending) {
      if (await notificationService.sentSince(p.userId, 'RSVP_PENDING', peladaId, since)) {
        skipped++;
        continue;
      }
      const delivered = await notificationService.notify([p.userId], {
        type: 'RSVP_PENDING',
        title: `Você vai na ${pelada.title}?`,
        body: `${when} · ${pelada.location}. Toque para responder.`,
        peladaId,
        quickRsvp: true,
      });
      if (delivered.length > 0) sent++;
      else muted++;
    }
    return { sent, skipped, muted, pending: pending.length };
  }

  /** Organizador volta todo mundo (cadastrado) para "nao respondeu". */
  async resetRsvps(peladaId: string, actorUserId: string) {
    const pelada = await this.ensureOrganizer(peladaId, actorUserId);
    if ((pelada as any).status !== 'OPEN') {
      throw this.createHttpError('Só dá para zerar as respostas com a lista aberta.', 400);
    }
    await prisma.peladaPlayer.updateMany({
      where: { peladaId, userId: { not: null } },
      data: { status: 'INVITED', attendanceStatus: 'PENDING' },
    });
    return this.getById(peladaId, actorUserId);
  }

  // ---------- despesas ----------
  async addExpense(
    peladaId: string,
    actorUserId: string,
    input: { description: string; amount: number; spentAt?: string }
  ) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const seriesId = pelada.seriesId || pelada.id;
    await prisma.expense.create({
      data: {
        seriesId,
        peladaId,
        description: input.description.trim(),
        amount: Math.round(input.amount * 100) / 100,
        spentAt: input.spentAt ? new Date(input.spentAt) : new Date(pelada.dateTime),
        createdBy: actorUserId,
      },
    });
    return { ok: true };
  }

  async deleteExpense(peladaId: string, actorUserId: string, expenseId: string) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const seriesId = pelada.seriesId || pelada.id;
    await prisma.expense.deleteMany({ where: { id: expenseId, seriesId } });
    return { ok: true };
  }

  /** Rotina diaria (Vercel Cron): lembrete do Pix, lista da proxima semana e votacoes vencidas. */
  async runDailyAutomations(now = new Date()) {
    const result = { paymentReminders: 0, rsvpReminders: 0, listsOpened: 0, votingsClosed: 0, errors: 0 };
    const recent = await prisma.pelada.findMany({
      where: {
        dateTime: {
          gte: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
          lte: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
        },
        status: { in: ['FINISHED', 'IN_PROGRESS', 'OPEN'] },
      },
    });

    for (const p of recent) {
      try {
        const envelope = this.parseTeamsEnvelope(p);
        const automation = envelope.config.automation || normalizeAutomation(null);

        if (p.status === 'OPEN' && automation.rsvpReminder && isRsvpReminderDay(p.dateTime, now)) {
          const r = await this.sendRsvpReminders(p.id, null, now);
          result.rsvpReminders += r.sent;
        }

        if (automation.paymentReminder && isPaymentReminderDay(p.dateTime, now)) {
          const r = await this.sendPaymentReminders(p.id, null, now);
          result.paymentReminders += r.sent;
        }

        if (p.dateTime.getTime() > now.getTime()) continue; // o resto vale so para peladas que ja aconteceram
        if (await this.closeVotingIfDue(p, now)) result.votingsClosed++;

        if (p.status === 'FINISHED' && p.isRecurring && automation.nextListDaysBefore > 0) {
          const seriesId = p.seriesId || p.id;
          const newer = await prisma.pelada.findFirst({
            where: { OR: [{ id: seriesId }, { seriesId }], dateTime: { gt: p.dateTime } },
            select: { id: true },
          });
          if (!newer) {
            const nextDate = calculateNextPeladaDate(new Date(p.dateTime), p.recurrenceDays, p.recurrenceDay);
            if (shouldOpenNextList(nextDate, automation.nextListDaysBefore, now)) {
              await this.startNextCycle(p.id, p.organizerId);
              result.listsOpened++;
            }
          }
        }
      } catch (error) {
        result.errors++;
        console.error('[automacoes] falha na pelada', p.id, error);
      }
    }
    return result;
  }

  async drawTeams(peladaId: string, actorUserId: string, input: DrawTeamsInput) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);

    const nextConfig: PeladaGameConfig = {
      ...envelope.config,
      ...(input.playersPerTeam !== undefined && { playersPerTeam: input.playersPerTeam }),
      ...(input.gameMode !== undefined && { gameMode: input.gameMode }),
      ...(input.drawMode !== undefined && { drawMode: input.drawMode }),
      ...(input.balancedByPosition !== undefined && {
        drawMode: input.balancedByPosition ? 'POSITION' : 'RANDOM',
      }),
      ...(input.fixedTeamsCount !== undefined && { fixedTeamsCount: input.fixedTeamsCount }),
      ...(input.teamNames && input.teamNames.length >= 2 && {
        teamNames: input.teamNames.map((n, i) => n.trim() || `Time ${i + 1}`),
      }),
      ...(input.maxConsecutiveWins !== undefined && {
        maxConsecutiveWins: input.maxConsecutiveWins,
      }),
    };

    const presentPlayers = await prisma.peladaPlayer.findMany({
      where: {
        peladaId,
        status: 'CONFIRMED',
        attendanceStatus: 'PRESENT',
      },
      include: {
        user: {
          select: { name: true, position: true },
        },
      },
    });

    if (presentPlayers.length < 2) {
      throw this.createHttpError(
        'Marque pelo menos 2 jogadores como Presente na chamada antes de sortear os times.',
        400
      );
    }

    const formattedPlayers = presentPlayers.map((p) => this.toDrawnPlayer(p));
    const skillById = new Map<string, number>();
    if (nextConfig.drawMode === 'BALANCED') {
      const seriesId = pelada.seriesId || pelada.id;
      const seriesEditions = await prisma.pelada.findMany({
        where: { OR: [{ id: seriesId }, { seriesId }] },
        select: { id: true, status: true, players: true, matchesJson: true },
      });
      const history = this.buildSkillHistory(seriesEditions, peladaId);
      const ratings = await this.loadSkillRatings(seriesId);
      for (const p of presentPlayers) {
        const key = this.playerKey(p);
        skillById.set(p.id, combinedSkill(ratings.get(key), history.get(key)));
      }
    }
    const goalkeepers = shuffleArray(formattedPlayers.filter((p) => p.isGoalkeeper));
    const fieldPlayers = formattedPlayers.filter((p) => !p.isGoalkeeper);

    let orderedField: DrawnTeamPlayer[] = [];
    if (nextConfig.drawMode === 'POSITION') {
      const buckets: DrawnTeamPlayer[][] = [[], [], [], []];
      for (const player of fieldPlayers) {
        buckets[getPositionBucket(player.position)].push(player);
      }
      orderedField = buckets.flatMap((bucket) => shuffleArray(bucket));
    } else {
      orderedField = shuffleArray(fieldPlayers);
    }

    const perTeam = nextConfig.playersPerTeam || pelada.playersPerTeam || 5;
    const isQueueMode = nextConfig.gameMode === 'WINNER_STAYS_QUEUE';
    const numTeams = isQueueMode ? 2 : Math.max(2, nextConfig.fixedTeamsCount || 3);

    while (nextConfig.teamNames.length < numTeams) {
      nextConfig.teamNames.push(`Time ${nextConfig.teamNames.length + 1}`);
    }

    const teams: DrawnTeam[] = Array.from({ length: numTeams }, (_, i) => ({
      name: nextConfig.teamNames[i] || `Time ${i + 1}`,
      players: [],
      consecutiveWins: 0,
    }));

    // Goalkeepers: max 1 per active team, excess goes to waitingQueue
    const activeGks = goalkeepers.slice(0, numTeams);
    const excessGks = goalkeepers.slice(numTeams);
    activeGks.forEach((gk, idx) => {
      teams[idx].players.push(gk);
    });

    // Field players: max perTeam per team, excess goes to waitingQueue
    const maxFieldSlots = numTeams * perTeam;
    const activeField = orderedField.slice(0, maxFieldSlots);
    const excessField = orderedField.slice(maxFieldSlots);

    if (nextConfig.drawMode === 'BALANCED') {
      const { teams: groups, totals } = balanceBySkill(
        activeField,
        (pl) => skillById.get(pl.id) ?? 3,
        numTeams,
        perTeam
      );
      groups.forEach((group, idx) => {
        teams[idx].players.push(...group);
        teams[idx].strength = totals[idx];
      });
    } else if (nextConfig.drawMode === 'POSITION') {
      activeField.forEach((player, idx) => {
        const cycle = Math.floor(idx / numTeams);
        const posInCycle = idx % numTeams;
        const teamIdx = cycle % 2 === 0 ? posInCycle : numTeams - 1 - posInCycle;
        teams[teamIdx].players.push(player);
      });
    } else {
      activeField.forEach((player, idx) => {
        teams[idx % numTeams].players.push(player);
      });
    }

    envelope.config = nextConfig;
    envelope.teams = teams;
    envelope.waitingQueue = [...excessField, ...excessGks];
    envelope.lastLoserPool = [];
    envelope.lastRotationSummary = null;
    envelope.lastRotation = null;
    envelope.liveMatch = null;
    assignImprovisedGoalkeepers(envelope);

    await prisma.pelada.update({
      where: { id: peladaId },
      data: {
        playersPerTeam: perTeam,
        teamsJson: JSON.stringify(envelope),
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  /** Desfaz a ultima partida encerrada (placar, rotacao e vitorias), se nada mudou depois. */
  async undoLastMatch(peladaId: string, actorUserId: string) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);
    const undo = envelope.lastMatchUndo;
    if (!undo) {
      throw this.createHttpError('Não há partida encerrada para desfazer.', 400);
    }
    if (undo.afterKey !== this.envelopeStateKey(envelope)) {
      throw this.createHttpError(
        'Algo mudou depois de encerrar a partida (gols, trocas ou chamada). Ajuste os times manualmente.',
        409
      );
    }

    if (undo.winIds.length > 0) {
      await prisma.peladaPlayer.updateMany({
        where: { id: { in: undo.winIds }, peladaId, wins: { gt: 0 } },
        data: { wins: { decrement: 1 } },
      });
    }

    const restored = { ...undo.snapshot, lastMatchUndo: null };
    await prisma.pelada.update({
      where: { id: peladaId },
      data: {
        teamsJson: JSON.stringify(restored),
        matchesJson: undo.matchesBefore,
      },
    });

    return this.getById(peladaId, actorUserId);
  }

  /**
   * Ajuste manual durante o jogo (substituicao, imprevisto, troca entre times):
   * - SWAP: troca dois jogadores de lugar (time, fila, perdedor anterior ou fora);
   * - MOVE: leva um jogador para um time ou para o fim da fila;
   * - REMOVE: tira o jogador do jogo (fica fora de times e fila).
   */
  async adjustTeams(peladaId: string, actorUserId: string, input: AdjustTeamsInput) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);
    this.markSeen(envelope);

    type Slot = { list: DrawnTeamPlayer[]; index: number; label: string };
    const locate = (playerId: string): Slot | null => {
      for (const team of envelope.teams) {
        const index = team.players.findIndex((p) => p.id === playerId);
        if (index >= 0) return { list: team.players, index, label: team.name };
      }
      const qi = envelope.waitingQueue.findIndex((p) => p.id === playerId);
      if (qi >= 0) return { list: envelope.waitingQueue, index: qi, label: 'fila' };
      const pi = envelope.lastLoserPool.findIndex((p) => p.id === playerId);
      if (pi >= 0) return { list: envelope.lastLoserPool, index: pi, label: 'fila' };
      return null;
    };
    const loadOutside = async (playerId: string): Promise<DrawnTeamPlayer> => {
      const record = await prisma.peladaPlayer.findFirst({
        where: { id: playerId, peladaId, status: 'CONFIRMED' },
        include: { user: { select: { name: true, position: true } } },
      });
      if (!record) throw this.createHttpError('Jogador não está confirmado nesta pelada', 404);
      return this.toDrawnPlayer(record);
    };

    const slotA = locate(input.playerId);
    const playerA = slotA ? slotA.list[slotA.index] : await loadOutside(input.playerId);
    let summary = '';

    if (input.action === 'SWAP') {
      if (!input.otherPlayerId || input.otherPlayerId === input.playerId) {
        throw this.createHttpError('Escolha outro jogador para a troca', 400);
      }
      const slotB = locate(input.otherPlayerId);
      const playerB = slotB ? slotB.list[slotB.index] : await loadOutside(input.otherPlayerId);
      if (!slotA && !slotB) {
        throw this.createHttpError('Pelo menos um dos jogadores precisa estar em um time ou na fila', 400);
      }
      if (slotA) slotA.list[slotA.index] = playerB;
      if (slotB) slotB.list[slotB.index] = playerA;
      summary = `Troca: ${playerB.name} entrou no lugar de ${playerA.name}${slotA ? ` (${slotA.label})` : ''}.`;
    } else if (input.action === 'MOVE') {
      if (!input.to) throw this.createHttpError('Escolha para onde mover o jogador', 400);
      if (slotA) slotA.list.splice(slotA.index, 1);
      if (input.to === 'QUEUE') {
        envelope.waitingQueue.push(playerA);
        summary = `${playerA.name} foi para o fim da fila.`;
      } else {
        const team = envelope.teams.find((t) => t.name === input.to);
        if (!team) throw this.createHttpError('Time não encontrado', 404);
        team.players.push(playerA);
        summary = `${playerA.name} entrou no ${team.name}.`;
      }
    } else {
      if (!slotA) throw this.createHttpError('Jogador não está em nenhum time nem na fila', 400);
      slotA.list.splice(slotA.index, 1);
      summary = `${playerA.name} saiu do jogo.`;
    }

    // goleiro "de verdade" que entrou no time cancela o improviso; time que perdeu o goleiro ganha um
    envelope.teams.forEach((t) => {
      if (t.players.some((p) => p.isGoalkeeper)) t.players.forEach((p) => delete p.improvisedGoalkeeper);
    });
    assignImprovisedGoalkeepers(envelope);
    envelope.lastRotation = null;
    envelope.lastRotationSummary = summary;

    this.markSeen(envelope);
    await prisma.pelada.update({
      where: { id: peladaId },
      data: { teamsJson: JSON.stringify(envelope) },
    });

    return this.getById(peladaId, actorUserId);
  }

  /**
   * Ranking da pelada no geral (todas as edicoes da serie) e da edicao pedida.
   * Agrupa por usuario (ou por nome, para convidados).
   */
  async getRanking(peladaId: string, currentUserId: string, seasonId?: string) {
    const pelada = await prisma.pelada.findUnique({
      where: { id: peladaId },
      select: { id: true, seriesId: true },
    });
    if (!pelada) throw this.createHttpError('Pelada nao encontrada', 404);

    const seriesId = pelada.seriesId || pelada.id;
    const editions = await prisma.pelada.findMany({
      where: { OR: [{ id: seriesId }, { seriesId }] },
      select: {
        id: true,
        status: true,
        dateTime: true,
        matchesJson: true,
        teamsJson: true,
        playersPerTeam: true,
        players: {
          include: { user: { select: { id: true, name: true, photoUrl: true } } },
        },
      },
    });

    const isMember = editions.some((e) => e.players.some((p: any) => p.userId === currentUserId));
    if (!isMember) {
      const anyMember = await prisma.peladaPlayer.findFirst({
        where: { peladaId: { in: editions.map((e) => e.id) }, userId: currentUserId },
      });
      if (!anyMember) throw this.createHttpError('Você não participa desta pelada', 403);
    }

    const finishedCount = editions.filter((e) => e.status === 'FINISHED').length;
    const thisEditionOnly = editions.filter((e) => e.id === peladaId);
    const editionEntries = this.buildStatLines(thisEditionOnly);
    const seriesEntries = this.buildStatLines(editions);

    const seasonsMap = new Map<string, Season>();
    for (const e of editions) {
      const s = seasonOf(e.dateTime);
      seasonsMap.set(s.id, s);
    }
    const thisEdition = editions.find((e) => e.id === peladaId);
    const selected = seasonFromId(seasonId) || seasonOf(thisEdition?.dateTime || new Date());
    seasonsMap.set(selected.id, selected);
    const seasonEditions = editions.filter((e) => e.dateTime >= selected.start && e.dateTime < selected.end);
    const seasonLines = this.buildStatLines(seasonEditions);

    return {
      editionsCount: finishedCount,
      edition: editionEntries,
      series: seriesEntries,
      seasons: Array.from(seasonsMap.values())
        .sort((a, b) => b.id.localeCompare(a.id))
        .map((s) => ({ id: s.id, label: s.label, shortLabel: s.shortLabel })),
      season: {
        id: selected.id,
        label: selected.label,
        shortLabel: selected.shortLabel,
        inProgress: selected.end.getTime() > Date.now(),
        editionsCount: seasonEditions.filter((e) => e.status === 'FINISHED').length,
        entries: seasonLines,
        awards: buildSeasonAwards(seasonLines),
      },
    };
  }

  async setManualTeams(peladaId: string, actorUserId: string, input: SetManualTeamsInput) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);

    const confirmed = await prisma.peladaPlayer.findMany({
      where: { peladaId, status: 'CONFIRMED' },
      include: {
        user: {
          select: { name: true, position: true },
        },
      },
    });

    const playerMap = new Map<string, { player: DrawnTeamPlayer; isPresent: boolean }>();
    for (const p of confirmed) {
      playerMap.set(p.id, {
        player: this.toDrawnPlayer(p),
        isPresent: p.attendanceStatus === 'PRESENT',
      });
    }

    const assignedIds = new Set<string>();
    const teams: DrawnTeam[] = input.teams.map((team) => {
      const players: DrawnTeamPlayer[] = [];
      for (const playerId of team.playerIds) {
        if (assignedIds.has(playerId)) continue;
        const found = playerMap.get(playerId);
        if (found) {
          assignedIds.add(playerId);
          players.push(found.player);
        }
      }
      return {
        name: team.name.trim(),
        players,
        consecutiveWins: 0,
      };
    });

    if (!teams.some((t) => t.players.length > 0)) {
      throw this.createHttpError('Selecione pelo menos um jogador confirmado para montar os times', 400);
    }

    const unassignedPresent = Array.from(playerMap.values())
      .filter((entry) => entry.isPresent && !assignedIds.has(entry.player.id))
      .map((entry) => entry.player);

    envelope.teams = teams;
    envelope.waitingQueue = unassignedPresent;
    envelope.lastLoserPool = [];
    envelope.lastRotationSummary = null;
    envelope.lastRotation = null;
    envelope.liveMatch = null;
    assignImprovisedGoalkeepers(envelope);

    await prisma.pelada.update({
      where: { id: peladaId },
      data: { teamsJson: JSON.stringify(envelope) },
    });

    return this.getById(peladaId, actorUserId);
  }

  async updateStatus(peladaId: string, actorUserId: string, input: UpdatePeladaStatusInput) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const envelope = this.parseTeamsEnvelope(pelada);

    if (input.status === 'IN_PROGRESS') {
      // On initial start (before any teams are drawn), pre-check confirmed players as PRESENT so manager can adjust latecomers easily
      const hasAnyCheckin = pelada.players.some(
        (p) => p.status === 'CONFIRMED' && p.attendanceStatus !== 'PENDING'
      );
      if (!hasAnyCheckin) {
        await prisma.peladaPlayer.updateMany({
          where: {
            peladaId,
            status: 'CONFIRMED',
            attendanceStatus: 'PENDING',
          },
          data: { attendanceStatus: 'PRESENT' },
        });
      }
    }

    if (input.status === 'FINISHED') {
      // Reset any stray votes and open Step 1 MVP voting cleanly
      await prisma.peladaPlayer.updateMany({
        where: { peladaId },
        data: {
          votedMvpForId: null,
          votedGoalkeeperForId: null,
          lineupVote: null,
        },
      });
      envelope.votingStatus = 'OPEN';
      envelope.finishedAt = new Date().toISOString();
    }

    await prisma.pelada.update({
      where: { id: peladaId },
      data: {
        status: input.status,
        teamsJson: JSON.stringify(envelope),
      },
    });

    if (input.status !== pelada.status && (input.status === 'IN_PROGRESS' || input.status === 'FINISHED')) {
      await notificationService.notify(
        await this.confirmedUserIds(peladaId),
        input.status === 'IN_PROGRESS'
          ? {
            type: 'GAME_STARTED',
            title: 'A pelada começou',
            body: `${pelada.title}: acompanhe o placar e quem está em campo.`,
            peladaId,
          }
          : {
            type: 'VOTING_OPEN',
            title: 'Votação do MVP aberta',
            body: `${pelada.title}: vote no craque do dia.`,
            peladaId,
          },
        { excludeUserId: actorUserId }
      );
    }

    return this.getById(peladaId, actorUserId);
  }

  async startNextCycle(peladaId: string, actorUserId: string) {
    const pelada = await this.ensureCanManage(peladaId, actorUserId);
    const previousEnvelope = this.parseTeamsEnvelope(pelada);
    const nextCycleEnvelope: StoredTeamsEnvelope = {
      version: 2,
      teams: [],
      waitingQueue: [],
      lastLoserPool: [],
      lastRotationSummary: null,
      config: previousEnvelope.config,
      votingStatus: 'OPEN',
    };

    const seriesId = pelada.seriesId || pelada.id;
    const nextDate = calculateNextPeladaDate(
      new Date(pelada.dateTime),
      pelada.recurrenceDays,
      pelada.recurrenceDay
    );

    const originalInviteCode = pelada.inviteCode;
    const archivedCode = await this.generateUniqueInviteCode();
    const isFree = isPeladaFree(pelada);

    const statusPriority = (p: any) => {
      if (p.role === 'ORGANIZER' || p.role === 'CO_ORGANIZER' || p.memberType === 'MENSALISTA') {
        return 0;
      }
      if (p.status === 'CONFIRMED') return 1;
      if (p.status === 'WAITLIST') return 2;
      return 3;
    };

    const registeredMembers = pelada.players
      .filter((p) => Boolean(p.userId))
      .sort((a, b) => {
        const diff = statusPriority(a) - statusPriority(b);
        if (diff !== 0) return diff;
        return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
      });

    // edicao nova: todo mundo comeca como "nao respondeu"; cada um confirma (linha/goleiro) ou avisa que nao vai
    const newPlayersData = registeredMembers.map((p) => {
      const nextStatus = 'INVITED';

      const unitPrice = getPlayerUnitPrice(pelada, { isGoalkeeper: false, memberType: p.memberType });
      const paymentStatus =
        unitPrice <= 0
          ? 'EXEMPT'
          : p.role === 'ORGANIZER' || p.memberType === 'MENSALISTA'
          ? 'PAID'
          : 'PENDING';

      return {
        userId: p.userId as string,
        role: p.userId === pelada.organizerId ? 'ORGANIZER' : p.role,
        status: nextStatus,
        isGoalkeeper: false,
        position: p.position,
        paymentStatus,
        attendanceStatus: 'PENDING',
        memberType: p.memberType || 'DIARISTA',
        goals: 0,
        assists: 0,
        wins: 0,
        votedMvpForId: null,
        votedGoalkeeperForId: null,
      };
    });

    if (!newPlayersData.some((p) => p.userId === pelada.organizerId)) {
      newPlayersData.unshift({
        userId: pelada.organizerId,
        role: 'ORGANIZER',
        status: 'INVITED',
        isGoalkeeper: false,
        position: null,
        paymentStatus: isFree ? 'EXEMPT' : 'PAID',
        attendanceStatus: 'PENDING',
        memberType: 'MENSALISTA',
        goals: 0,
        assists: 0,
        wins: 0,
        votedMvpForId: null,
        votedGoalkeeperForId: null,
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      await tx.pelada.update({
        where: { id: peladaId },
        data: {
          status: 'FINISHED',
          inviteCode: archivedCode,
          seriesId,
        },
      });

      return tx.pelada.create({
        data: {
          seriesId,
          title: pelada.title,
          sport: pelada.sport,
          dateTime: nextDate,
          location: pelada.location,
          locationAddress: pelada.locationAddress,
          price: pelada.price,
          priceGoalkeeper: pelada.priceGoalkeeper,
          priceMonthly: pelada.priceMonthly,
          isRecurring: pelada.isRecurring,
          recurrenceDay: pelada.recurrenceDay,
          recurrenceDays: pelada.recurrenceDays,
          maxPlayers: pelada.maxPlayers,
          inviteCode: originalInviteCode,
          isPublic: pelada.isPublic,
          pixKey: pelada.pixKey,
          goalkeepersExempt: pelada.goalkeepersExempt,
          playersPerTeam: nextCycleEnvelope.config.playersPerTeam,
          cancelDeadlineHours: pelada.cancelDeadlineHours,
          durationHours: pelada.durationHours ?? 2,
          whatsappGroupUrl: pelada.whatsappGroupUrl,
          teamsJson: JSON.stringify(nextCycleEnvelope),
          organizerId: pelada.organizerId,
          status: 'OPEN',
          players: {
            create: newPlayersData,
          },
        },
      });
    });

    const seriesForNotify = created.seriesId || created.id;
    const members = await prisma.peladaPlayer.findMany({
      where: { pelada: { OR: [{ id: seriesForNotify }, { seriesId: seriesForNotify }] }, userId: { not: null } },
      select: { userId: true },
      distinct: ['userId'],
    });
    await notificationService.notify(
      members.map((m) => m.userId),
      {
        type: 'NEW_EDITION',
        title: `Lista aberta: ${created.title}`,
        body: `${this.formatWhenBrasilia(created.dateTime)} · ${created.location}. Confirme sua presença.`,
        peladaId: created.id,
      },
      { excludeUserId: actorUserId }
    );

    return this.getById(created.id, actorUserId);
  }

  private async createRecurringInstances(
    basePelada: any,
    organizerPosition: string | null,
    count: number
  ) {
    const baseDate = new Date(basePelada.dateTime);
    const isFree = isPeladaFree(basePelada);

    for (let i = 1; i <= count; i++) {
      const nextDate = new Date(baseDate);
      nextDate.setDate(nextDate.getDate() + 7 * i);
      const inviteCode = await this.generateUniqueInviteCode();

      await prisma.pelada.create({
        data: {
          title: basePelada.title,
          sport: basePelada.sport,
          dateTime: nextDate,
          location: basePelada.location,
          locationAddress: basePelada.locationAddress,
          price: basePelada.price,
          priceGoalkeeper: basePelada.priceGoalkeeper ?? null,
          priceMonthly: basePelada.priceMonthly ?? null,
          isRecurring: true,
          recurrenceDay: basePelada.recurrenceDay,
          maxPlayers: basePelada.maxPlayers,
          inviteCode,
          isPublic: basePelada.isPublic,
          pixKey: basePelada.pixKey,
          goalkeepersExempt: basePelada.goalkeepersExempt,
          playersPerTeam: basePelada.playersPerTeam,
          cancelDeadlineHours: basePelada.cancelDeadlineHours,
          durationHours: basePelada.durationHours ?? 2,
          whatsappGroupUrl: basePelada.whatsappGroupUrl || null,
          organizerId: basePelada.organizerId,
          players: {
            create: {
              userId: basePelada.organizerId,
              role: 'ORGANIZER',
              status: 'INVITED',
              isGoalkeeper: false,
              memberType: 'MENSALISTA',
              position: organizerPosition,
              paymentStatus: isFree ? 'EXEMPT' : 'PAID',
            },
          },
        },
      });
    }
  }
}
