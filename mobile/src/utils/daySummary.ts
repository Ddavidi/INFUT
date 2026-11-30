// Resumo do dia (MVP, artilheiro, garcom, time do dia e placares) usado no card para o WhatsApp
import type { MatchRecord, Pelada, PeladaGameConfig } from '../types';
import { getTeamColor } from './teamColors';

export interface SummaryPerson {
  name: string;
  photoUrl: string | null;
  value: number;
}

export interface DaySummary {
  title: string;
  dateLabel: string;
  mvp: (SummaryPerson & { votes: number }) | null;
  topScorer: SummaryPerson | null;
  topAssist: SummaryPerson | null;
  teamOfDay: { name: string; wins: number; color: string; photoUrl: string | null } | null;
  results: { teamA: string; teamB: string; scoreA: number; scoreB: number; colorA: string; colorB: string; winner: string }[];
  totalGoals: number;
  matchesCount: number;
  inviteCode: string;
  /** Selecao da semana (so com a votacao encerrada) */
  lineup: {
    formation: number[];
    goalkeeper: (SummaryPerson & { votes: number }) | null;
    /** linha na ordem do campo (defesa -> ataque); null = vazio */
    line: ((SummaryPerson & { votes: number }) | null)[];
  } | null;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function formatSummaryDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${WEEKDAYS[d.getDay()]}, ${dd}/${mm}/${d.getFullYear()}`;
}

function top(list: { name: string; photoUrl: string | null; n: number }[]): SummaryPerson | null {
  const best = [...list].filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  if (best.length === 0) return null;
  // empate no topo: mostra os dois primeiros nomes
  const tied = best.filter((x) => x.n === best[0].n);
  const name = tied.length > 1 ? tied.slice(0, 2).map((x) => x.name.split(' ')[0]).join(' e ') : best[0].name;
  return { name, photoUrl: tied.length > 1 ? null : best[0].photoUrl, value: best[0].n };
}

function buildLineup(pelada: { votingStatus?: string; lineup?: Pelada['lineup'] }): DaySummary['lineup'] {
  const lu = pelada.lineup;
  const team = lu?.teamOfTheDay;
  if (pelada.votingStatus !== 'CLOSED' || !lu || !team || (!team.goalkeeper && team.line.length === 0)) return null;
  const pick = (p: { name: string; photoUrl: string | null; votes: number } | null | undefined) =>
    p ? { name: p.name, photoUrl: p.photoUrl, value: p.votes, votes: p.votes } : null;
  const bySlot = team.lineBySlot || [...team.line].reverse();
  return {
    formation: lu.formation,
    goalkeeper: pick(team.goalkeeper),
    line: Array.from({ length: lu.size }, (_, i) => pick(bySlot[i])),
  };
}

export function buildDaySummary(pelada: Pick<Pelada, 'title' | 'dateTime' | 'players' | 'matches' | 'mvpRanking' | 'inviteCode'> & {
  gameConfig?: PeladaGameConfig;
  votingStatus?: string;
  lineup?: Pelada['lineup'];
}): DaySummary {
  const confirmed = (pelada.players || []).filter((p) => p.status === 'CONFIRMED');
  const people = confirmed.map((p) => ({
    id: p.id,
    name: p.displayName || p.user?.name || p.guestName || 'Jogador',
    photoUrl: p.user?.photoUrl || null,
    goals: p.goals || 0,
    assists: p.assists || 0,
  }));
  const matches: MatchRecord[] = pelada.matches || [];
  const cfg = pelada.gameConfig;

  const winsByTeam = new Map<string, number>();
  for (const m of matches) {
    if (m.winner && m.winner !== 'EMPATE') winsByTeam.set(m.winner, (winsByTeam.get(m.winner) || 0) + 1);
  }
  const teamBest = Array.from(winsByTeam.entries()).sort((a, b) => b[1] - a[1]);
  const teamOfDay =
    teamBest.length > 0 && (teamBest.length === 1 || teamBest[0][1] > teamBest[1][1])
      ? {
          name: teamBest[0][0],
          wins: teamBest[0][1],
          color: getTeamColor(cfg, teamBest[0][0]),
          photoUrl: cfg?.teamPhotos?.[teamBest[0][0]] || null,
        }
      : null;

  const mvpEntry = pelada.votingStatus === 'CLOSED' ? pelada.mvpRanking?.[0] : undefined;
  const mvpPerson = mvpEntry ? people.find((p) => p.id === mvpEntry.playerId) : undefined;

  return {
    title: pelada.title,
    dateLabel: formatSummaryDate(pelada.dateTime),
    mvp: mvpEntry
      ? { name: mvpEntry.displayName, photoUrl: mvpPerson?.photoUrl || null, value: mvpEntry.votes, votes: mvpEntry.votes }
      : null,
    topScorer: top(people.map((p) => ({ name: p.name, photoUrl: p.photoUrl, n: p.goals }))),
    topAssist: top(people.map((p) => ({ name: p.name, photoUrl: p.photoUrl, n: p.assists }))),
    teamOfDay,
    results: matches.map((m) => ({
      teamA: m.teamAName,
      teamB: m.teamBName,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      colorA: getTeamColor(cfg, m.teamAName),
      colorB: getTeamColor(cfg, m.teamBName),
      winner: m.winner,
    })),
    totalGoals: matches.reduce((s, m) => s + (m.scoreA || 0) + (m.scoreB || 0), 0),
    matchesCount: matches.length,
    inviteCode: pelada.inviteCode,
    lineup: buildLineup(pelada),
  };
}
