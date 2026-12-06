// Pelada API calls
import api from './api';
import {
  AttendanceStatus,
  CreatePeladaInput,
  MemberType,
  PaymentStatus,
  Pelada,
  PeladaDrawMode,
  PeladaGameConfig,
  PeladaGameMode,
  PeladaLifecycleStatus,
  PeladaVotingStatus,
  PeladaRanking,
  MonthlyCash,
} from '../types';

export async function createPelada(data: CreatePeladaInput): Promise<Pelada> {
  const response = await api.post('/peladas', data);
  return response.data;
}

export async function updatePelada(
  id: string,
  data: Partial<CreatePeladaInput>
): Promise<Pelada> {
  const response = await api.put(`/peladas/${id}`, data);
  return response.data;
}

export async function listPeladas(): Promise<Pelada[]> {
  const response = await api.get('/peladas');
  return response.data;
}

export async function explorePeladas(params?: {
  sport?: string;
  region?: string;
  search?: string;
}): Promise<Pelada[]> {
  const response = await api.get('/peladas/explore', { params });
  return response.data;
}

export async function getPeladaById(id: string): Promise<Pelada> {
  const response = await api.get(`/peladas/${id}`);
  return response.data;
}

export async function getPublicPeladaByCode(inviteCode: string): Promise<Pelada> {
  const response = await api.get(`/peladas/public/${encodeURIComponent(inviteCode.trim())}`);
  return response.data;
}

export async function deletePelada(id: string): Promise<void> {
  await api.delete(`/peladas/${id}`);
}

export async function joinPeladaByCode(inviteCode: string): Promise<Pelada> {
  const response = await api.post('/peladas/join-code', { inviteCode });
  return response.data;
}

export async function rsvpPelada(
  peladaId: string,
  data: { status: 'CONFIRMED' | 'DECLINED'; isGoalkeeper?: boolean; position?: string | null }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/rsvp`, data);
  return response.data;
}

export async function addGuestPlayer(
  peladaId: string,
  data: { guestName: string; isGoalkeeper?: boolean; position?: string | null }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/guests`, data);
  return response.data;
}

export async function removePlayerFromPelada(
  peladaId: string,
  playerId: string
): Promise<Pelada> {
  const response = await api.delete(`/peladas/${peladaId}/players/${playerId}`);
  return response.data;
}

export async function updatePlayerRole(
  peladaId: string,
  playerId: string,
  role: 'CO_ORGANIZER' | 'PLAYER'
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/players/${playerId}/role`, { role });
  return response.data;
}

/** Organizador muda a situacao de alguem na lista (fura o limite de vagas) */
export async function updatePlayerListStatus(
  peladaId: string,
  playerId: string,
  status: 'CONFIRMED' | 'WAITLIST' | 'DECLINED' | 'INVITED',
  isGoalkeeper?: boolean
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/players/${playerId}/status`, {
    status,
    ...(isGoalkeeper !== undefined ? { isGoalkeeper } : {}),
  });
  return response.data;
}

export async function updatePlayerPayment(
  peladaId: string,
  playerId: string,
  paymentStatus: PaymentStatus
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/players/${playerId}/payment`, {
    paymentStatus,
  });
  return response.data;
}

export async function updatePlayerCheckin(
  peladaId: string,
  playerId: string,
  data: { attendanceStatus?: AttendanceStatus; memberType?: MemberType }
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/players/${playerId}/checkin`, data);
  return response.data;
}

export async function updatePlayerStats(
  peladaId: string,
  playerId: string,
  data: { goals: number; assists: number; ownGoals?: number }
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/players/${playerId}/stats`, data);
  return response.data;
}

export async function drawPeladaTeams(
  peladaId: string,
  data: {
    playersPerTeam?: number;
    balancedByPosition?: boolean;
    teamNames?: string[];
    gameMode?: PeladaGameMode;
    drawMode?: PeladaDrawMode;
    fixedTeamsCount?: number;
  }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/draw-teams`, data);
  return response.data;
}

export async function updatePeladaGameConfig(
  peladaId: string,
  config: Partial<PeladaGameConfig>
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/game-config`, config);
  return response.data;
}

export async function batchUpdatePlayerCheckin(
  peladaId: string,
  data: { attendanceStatus: 'PENDING' | 'PRESENT' | 'INJURED'; playerIds?: string[] }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/checkin-batch`, data);
  return response.data;
}

export async function updatePeladaVotingStatus(
  peladaId: string,
  votingStatus: PeladaVotingStatus
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/voting-status`, { votingStatus });
  return response.data;
}

export async function setManualPeladaTeams(
  peladaId: string,
  teams: { name: string; playerIds: string[] }[]
): Promise<Pelada> {
  const response = await api.put(`/peladas/${peladaId}/teams`, { teams });
  return response.data;
}

export async function updatePeladaStatus(
  peladaId: string,
  status: PeladaLifecycleStatus
): Promise<Pelada> {
  const response = await api.patch(`/peladas/${peladaId}/status`, { status });
  return response.data;
}

export async function startNextPeladaCycle(peladaId: string): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/next-cycle`);
  return response.data;
}

export async function recordPeladaMatch(
  peladaId: string,
  data: {
    teamAName: string;
    teamBName: string;
    scoreA: number;
    scoreB: number;
    leavingTeamName?: string;
  }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/matches`, data);
  return response.data;
}

/** Envia a selecao da pelada (goleiro + jogadores de linha) */
export async function voteLineup(
  peladaId: string,
  vote: { goalkeeperId: string; lineIds: string[] }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/vote-lineup`, vote);
  return response.data;
}

/** Voto completo: MVP + selecao da pelada num envio so */
export async function voteBallot(
  peladaId: string,
  ballot: { mvpPlayerId: string; lineup?: { goalkeeperId: string; lineIds: string[] } }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/vote-ballot`, ballot);
  return response.data;
}

/** So o organizador: inclui na votacao alguem da lista ou um convidado novo */
export async function addVotingParticipant(
  peladaId: string,
  input: { playerId?: string; guestName?: string; isGoalkeeper?: boolean }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/voting/participants`, input);
  return response.data;
}

export async function voteMvp(
  peladaId: string,
  targetPlayerId: string
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/vote-mvp`, { targetPlayerId });
  return response.data;
}

export async function voteGoalkeeper(
  peladaId: string,
  targetPlayerId: string
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/vote-goalkeeper`, { targetPlayerId });
  return response.data;
}

// ---------- Sincronizacao em tempo real ----------

export async function getPeladaSyncVersion(
  peladaId: string
): Promise<{ syncVersion: string; status: string; serverNow: number }> {
  const response = await api.get(`/peladas/${peladaId}/sync`, {
    params: { t: Date.now() },
  });
  return response.data;
}

// ---------- Sumula ao vivo ----------

export async function addLiveGoal(
  peladaId: string,
  data: { teamName: string; scorerId?: string | null; assistId?: string | null; ownGoal?: boolean }
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/live/goals`, data);
  return response.data;
}

export async function removeLiveGoal(peladaId: string, eventId: string): Promise<Pelada> {
  const response = await api.delete(`/peladas/${peladaId}/live/goals/${eventId}`);
  return response.data;
}

export async function setLiveMatchup(
  peladaId: string,
  data: { teamAName: string; teamBName: string }
): Promise<Pelada> {
  const response = await api.put(`/peladas/${peladaId}/live/matchup`, data);
  return response.data;
}

export async function controlLiveTimer(
  peladaId: string,
  action: 'START' | 'PAUSE' | 'RESET'
): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/live/timer`, { action });
  return response.data;
}

export async function setTeamPhoto(
  peladaId: string,
  teamName: string,
  photoUrl: string | null
): Promise<Pelada> {
  const response = await api.put(`/peladas/${peladaId}/team-photo`, { teamName, photoUrl });
  return response.data;
}

export type AdjustTeamsAction =
  | { action: 'SWAP'; playerId: string; otherPlayerId: string }
  | { action: 'MOVE'; playerId: string; to: string }
  | { action: 'REMOVE'; playerId: string };

/** Ajuste manual dos times durante o jogo (troca, mover para time/fila, tirar do jogo) */
export async function adjustPeladaTeams(peladaId: string, input: AdjustTeamsAction): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/teams/adjust`, input);
  return response.data;
}

/** Ranking da edicao e da pelada no geral (todas as edicoes da serie) */
export async function getPeladaRanking(peladaId: string, season?: string): Promise<PeladaRanking> {
  const response = await api.get(`/peladas/${peladaId}/ranking`, { params: season ? { season } : undefined });
  return response.data;
}

/** Caixa somando todas as edicoes do mes (organizador) */
export async function getMonthlyCash(peladaId: string, month?: string): Promise<MonthlyCash> {
  const response = await api.get(`/peladas/${peladaId}/finance`, { params: month ? { month } : undefined });
  return response.data;
}

/** Lembra no app quem ainda nao respondeu (no maximo 1 vez a cada 6h por pessoa) */
export async function sendRsvpReminders(peladaId: string): Promise<{ sent: number; skipped: number; muted: number; pending: number }> {
  const response = await api.post(`/peladas/${peladaId}/rsvp-reminders`);
  return response.data;
}

/** Organizador volta todo mundo para "nao respondeu" */
export async function resetPeladaRsvps(peladaId: string): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/rsvp-reset`);
  return response.data;
}

export async function addPeladaExpense(peladaId: string, input: { description: string; amount: number }): Promise<void> {
  await api.post(`/peladas/${peladaId}/expenses`, input);
}

export async function deletePeladaExpense(peladaId: string, expenseId: string): Promise<void> {
  await api.delete(`/peladas/${peladaId}/expenses/${expenseId}`);
}

/** Lembra no app quem ainda nao pagou (no maximo 1 vez a cada 6h por pessoa) */
export async function sendPaymentReminders(peladaId: string): Promise<{ sent: number; skipped: number; muted: number; pending: number }> {
  const response = await api.post(`/peladas/${peladaId}/payment-reminders`);
  return response.data;
}

/** Nivel de 1 a 5 dado pelo organizador (null apaga e volta ao automatico) */
export async function setPlayerSkillRating(peladaId: string, playerKey: string, rating: number | null): Promise<void> {
  await api.put(`/peladas/${peladaId}/skill-ratings`, { playerKey, rating });
}

/** Desfaz a ultima partida encerrada (placar, rotacao e vitorias) */
export async function undoLastPeladaMatch(peladaId: string): Promise<Pelada> {
  const response = await api.post(`/peladas/${peladaId}/matches/undo`);
  return response.data;
}
