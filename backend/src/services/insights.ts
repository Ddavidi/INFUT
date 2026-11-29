// Calculos puros usados pelo caixa do mes, temporadas e sorteio equilibrado (sem banco, faceis de testar).

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Data no fuso de Brasilia (UTC-3) como campos UTC */
function toBrt(date: Date) {
  return new Date(date.getTime() - BRT_OFFSET_MS);
}

function fromBrtParts(year: number, monthIndex: number, day = 1) {
  return new Date(Date.UTC(year, monthIndex, day) + BRT_OFFSET_MS);
}

// ---------------- Meses ----------------

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function monthKeyOf(date: Date): string {
  const d = toBrt(date);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function parseMonthKey(key: string | undefined | null, fallback: Date = new Date()) {
  const m = /^(\d{4})-(\d{2})$/.exec(key || '');
  const ref = toBrt(fallback);
  const year = m ? Number(m[1]) : ref.getUTCFullYear();
  const monthIndex = m ? Math.min(11, Math.max(0, Number(m[2]) - 1)) : ref.getUTCMonth();
  const start = fromBrtParts(year, monthIndex);
  const end = fromBrtParts(monthIndex === 11 ? year + 1 : year, (monthIndex + 1) % 12);
  return {
    key: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
    label: `${MONTHS[monthIndex][0].toUpperCase()}${MONTHS[monthIndex].slice(1)} de ${year}`,
    start,
    end,
  };
}

// ---------------- Caixa do mes ----------------

export type PaymentStatus = 'PENDING' | 'WAITING_CONFIRMATION' | 'PAID' | 'EXEMPT';

export interface CashRecord {
  key: string; // jogador (u:<id> ou g:<nome>)
  name: string;
  photoUrl: string | null;
  isOrganizer: boolean;
  isMonthly: boolean; // mensalista
  amount: number; // valor desta edicao (avulso/goleiro) ou da mensalidade (mensalista)
  status: PaymentStatus;
}

export interface CashEdition {
  id: string;
  dateTime: Date;
  status: string;
  records: CashRecord[];
}

export interface CashDebtor {
  key: string;
  name: string;
  photoUrl: string | null;
  amount: number;
  waiting: number;
  items: { editionId: string; dateTime: Date; amount: number; status: PaymentStatus; monthly: boolean }[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Soma o caixa de todas as edicoes do mes.
 * Avulsos e goleiros pagam por edicao. Mensalista paga uma vez no mes:
 * conta como pago se alguma edicao do mes estiver paga, em analise se alguma estiver em analise.
 */
export function buildMonthlyCash(editions: CashEdition[]) {
  const sorted = [...editions].sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());
  let received = 0;
  let waiting = 0;
  let pending = 0;
  const debtors = new Map<string, CashDebtor>();
  const monthly = new Map<string, { rec: CashRecord; editionId: string; dateTime: Date; statuses: PaymentStatus[] }>();

  const addDebt = (rec: CashRecord, editionId: string, dateTime: Date, status: PaymentStatus, amount: number, isMonthly: boolean) => {
    const d = debtors.get(rec.key) || { key: rec.key, name: rec.name, photoUrl: rec.photoUrl, amount: 0, waiting: 0, items: [] };
    if (status === 'WAITING_CONFIRMATION') d.waiting = round2(d.waiting + amount);
    else d.amount = round2(d.amount + amount);
    d.items.push({ editionId, dateTime, amount, status, monthly: isMonthly });
    debtors.set(rec.key, d);
  };

  const editionRows = sorted.map((e) => {
    let eReceived = 0;
    let eOpen = 0;
    let players = 0;
    for (const rec of e.records) {
      players += 1;
      if (rec.isOrganizer || rec.amount <= 0 || rec.status === 'EXEMPT') continue;
      if (rec.isMonthly) {
        const m = monthly.get(rec.key) || { rec, editionId: e.id, dateTime: e.dateTime, statuses: [] };
        m.statuses.push(rec.status);
        monthly.set(rec.key, m);
        continue;
      }
      if (rec.status === 'PAID') {
        eReceived += rec.amount;
        received += rec.amount;
      } else {
        eOpen += rec.amount;
        if (rec.status === 'WAITING_CONFIRMATION') waiting += rec.amount;
        else pending += rec.amount;
        addDebt(rec, e.id, e.dateTime, rec.status, rec.amount, false);
      }
    }
    return { id: e.id, dateTime: e.dateTime, status: e.status, players, received: round2(eReceived), open: round2(eOpen) };
  });

  let monthlyPaid = 0;
  const monthlyMembers = Array.from(monthly.values()).map(({ rec, editionId, dateTime, statuses }) => {
    const status: PaymentStatus = statuses.includes('PAID')
      ? 'PAID'
      : statuses.includes('WAITING_CONFIRMATION')
        ? 'WAITING_CONFIRMATION'
        : 'PENDING';
    if (status === 'PAID') {
      received += rec.amount;
      monthlyPaid += 1;
    } else {
      if (status === 'WAITING_CONFIRMATION') waiting += rec.amount;
      else pending += rec.amount;
      addDebt(rec, editionId, dateTime, status, rec.amount, true);
    }
    return { key: rec.key, name: rec.name, photoUrl: rec.photoUrl, amount: rec.amount, status };
  });

  const expected = received + waiting + pending;
  return {
    totals: {
      received: round2(received),
      waiting: round2(waiting),
      pending: round2(pending),
      expected: round2(expected),
      paidPct: expected > 0 ? Math.round((received / expected) * 100) : 0,
    },
    editions: editionRows,
    monthly: {
      members: monthlyMembers.sort((a, b) => a.name.localeCompare(b.name)),
      paidCount: monthlyPaid,
    },
    debtors: Array.from(debtors.values())
      .filter((d) => d.amount > 0 || d.waiting > 0)
      .sort((a, b) => b.amount - a.amount || b.waiting - a.waiting || a.name.localeCompare(b.name)),
  };
}

// ---------------- Temporadas (semestres) ----------------

export interface Season {
  id: string; // 2026.2
  label: string; // 2º semestre de 2026
  shortLabel: string; // 2026/2
  start: Date;
  end: Date;
}

export function seasonOf(date: Date): Season {
  const d = toBrt(date);
  const year = d.getUTCFullYear();
  const half = d.getUTCMonth() < 6 ? 1 : 2;
  return seasonFromId(`${year}.${half}`)!;
}

export function seasonFromId(id: string | null | undefined): Season | null {
  const m = /^(\d{4})\.([12])$/.exec(id || '');
  if (!m) return null;
  const year = Number(m[1]);
  const half = Number(m[2]);
  const start = fromBrtParts(year, half === 1 ? 0 : 6);
  const end = half === 1 ? fromBrtParts(year, 6) : fromBrtParts(year + 1, 0);
  return { id: `${year}.${half}`, label: `${half}º semestre de ${year}`, shortLabel: `${year}/${half}`, start, end };
}

export interface StatLine {
  key: string;
  name: string;
  photoUrl: string | null;
  userId: string | null;
  games: number;
  goals: number;
  assists: number;
  ownGoals: number;
  wins: number;
  mvps: number;
}

export type AwardKind = 'TOP_SCORER' | 'TOP_ASSISTS' | 'MVP' | 'MOST_WINS' | 'IRON_MAN';

export interface SeasonAward {
  kind: AwardKind;
  title: string;
  value: number;
  unit: string;
  winners: { key: string; name: string; photoUrl: string | null; userId: string | null }[];
}

const AWARD_DEFS: { kind: AwardKind; title: string; unit: [string, string]; field: keyof StatLine }[] = [
  { kind: 'TOP_SCORER', title: 'Artilheiro', unit: ['gol', 'gols'], field: 'goals' },
  { kind: 'TOP_ASSISTS', title: 'Garçom', unit: ['assistência', 'assistências'], field: 'assists' },
  { kind: 'MVP', title: 'Craque da temporada', unit: ['MVP', 'MVPs'], field: 'mvps' },
  { kind: 'MOST_WINS', title: 'Mais vitórias', unit: ['vitória', 'vitórias'], field: 'wins' },
  { kind: 'IRON_MAN', title: 'Presença de ferro', unit: ['jogo', 'jogos'], field: 'games' },
];

/** Premios da temporada: o maior em cada estatistica (empates dividem o premio). */
export function buildSeasonAwards(lines: StatLine[]): SeasonAward[] {
  const awards: SeasonAward[] = [];
  for (const def of AWARD_DEFS) {
    const max = Math.max(0, ...lines.map((l) => Number(l[def.field]) || 0));
    if (max <= 0) continue;
    const winners = lines
      .filter((l) => Number(l[def.field]) === max)
      .map((l) => ({ key: l.key, name: l.name, photoUrl: l.photoUrl, userId: l.userId }));
    if (winners.length > 3) continue; // empate demais nao vira premio
    awards.push({ kind: def.kind, title: def.title, value: max, unit: max === 1 ? def.unit[0] : def.unit[1], winners });
  }
  return awards;
}

// ---------------- Sorteio equilibrado ----------------

export interface SkillHistory {
  games: number;
  goals: number;
  assists: number;
  wins: number;
  mvps: number;
}

/**
 * Nota de 1 a 5 a partir do historico na pelada. Sem jogos suficientes fica perto de 3 (media).
 * Peso maior para gols e vitorias por jogo; MVP e assistencias completam.
 */
export function skillFromHistory(h: SkillHistory | undefined | null): number {
  if (!h || h.games <= 0) return 3;
  const perGame = (n: number) => n / h.games;
  // por edicao (uma noite tem varios jogos curtos): gols ~0-6, vitorias ~0-6
  const raw = perGame(h.goals) * 0.5 + perGame(h.assists) * 0.35 + perGame(h.wins) * 0.15 + perGame(h.mvps) * 1.0;
  // raw tipico: 0 (fraco) a ~3 (muito forte) -> 1 a 5
  const fromStats = 1 + Math.min(4, raw * 1.3);
  // pouca amostra puxa para a media
  const confidence = Math.min(1, h.games / 4);
  return Math.round((3 + (fromStats - 3) * confidence) * 100) / 100;
}

/** Nota final: a do organizador (1-5) pesa mais que a das estatisticas quando existe. */
export function combinedSkill(manual: number | null | undefined, history: SkillHistory | undefined | null): number {
  const stats = skillFromHistory(history);
  if (!manual) return stats;
  return Math.round((manual * 0.65 + stats * 0.35) * 100) / 100;
}

/**
 * Distribui jogadores em times com soma de nivel parecida.
 * Ordena do mais forte ao mais fraco (com um pouco de sorte para nao repetir sempre o mesmo sorteio)
 * e coloca cada um no time mais fraco que ainda tem vaga.
 */
export function balanceBySkill<T>(
  players: T[],
  skillOf: (p: T) => number,
  numTeams: number,
  perTeam: number,
  rng: () => number = Math.random,
  initialTotals: number[] = []
): { teams: T[][]; totals: number[] } {
  const teams: T[][] = Array.from({ length: numTeams }, () => []);
  const totals = Array.from({ length: numTeams }, (_, i) => initialTotals[i] || 0);
  // times com o mesmo numero de jogadores (no maximo 1 de diferenca)
  const cap = Math.min(perTeam, Math.ceil(players.length / Math.max(1, numTeams)));
  const ordered = players
    .map((p) => ({ p, s: skillOf(p), jitter: (rng() - 0.5) * 0.6 }))
    .sort((a, b) => b.s + b.jitter - (a.s + a.jitter));
  for (const { p, s } of ordered) {
    let best = -1;
    for (let i = 0; i < numTeams; i++) {
      if (teams[i].length >= cap) continue;
      if (
        best === -1 ||
        totals[i] < totals[best] - 1e-9 ||
        (Math.abs(totals[i] - totals[best]) < 1e-9 && teams[i].length < teams[best].length)
      ) {
        best = i;
      }
    }
    if (best === -1) break;
    teams[best].push(p);
    totals[best] += s;
  }
  return { teams, totals: totals.map((t) => Math.round(t * 100) / 100) };
}
