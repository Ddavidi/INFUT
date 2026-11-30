// Testes do caixa do mes, temporadas e sorteio equilibrado (sem banco): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  balanceBySkill,
  buildMonthlyCash,
  buildSeasonAwards,
  CashEdition,
  CashRecord,
  combinedSkill,
  monthKeyOf,
  parseMonthKey,
  seasonFromId,
  seasonOf,
  skillFromHistory,
  StatLine,
} from './insights';

test('mes e temporada usam o horario de Brasilia', () => {
  // 01/12 01:00 UTC ainda e 30/11 22:00 em Brasilia
  assert.equal(monthKeyOf(new Date('2026-12-01T01:00:00Z')), '2026-11');
  const nov = parseMonthKey('2026-11');
  assert.equal(nov.label, 'Novembro de 2026');
  assert.equal(nov.start.toISOString(), '2026-11-01T03:00:00.000Z');
  assert.equal(nov.end.toISOString(), '2026-12-01T03:00:00.000Z');
  assert.equal(parseMonthKey('2026-12').end.toISOString(), '2027-01-01T03:00:00.000Z');
  assert.equal(seasonOf(new Date('2026-07-01T02:00:00Z')).id, '2026.1'); // 30/06 23h em Brasilia
  assert.equal(seasonOf(new Date('2026-11-29T12:00:00Z')).label, '2º semestre de 2026');
  assert.equal(seasonFromId('2026.2')!.end.toISOString(), '2027-01-01T03:00:00.000Z');
  assert.equal(seasonFromId('2026.3'), null);
});

const R = (key: string, amount: number, status: CashRecord['status'], extra: Partial<CashRecord> = {}): CashRecord => ({
  key,
  name: key,
  photoUrl: null,
  isOrganizer: false,
  isMonthly: false,
  amount,
  status,
  ...extra,
});

test('caixa do mes soma avulsos por edicao e mensalista uma vez', () => {
  const editions: CashEdition[] = [
    {
      id: 'e1',
      dateTime: new Date('2026-11-03T22:00:00Z'),
      status: 'FINISHED',
      records: [
        R('org', 20, 'PENDING', { isOrganizer: true }),
        R('ana', 20, 'PAID'),
        R('bia', 20, 'PENDING'),
        R('gk', 0, 'EXEMPT'),
        R('men', 80, 'PAID', { isMonthly: true }),
      ],
    },
    {
      id: 'e2',
      dateTime: new Date('2026-11-10T22:00:00Z'),
      status: 'FINISHED',
      records: [
        R('ana', 20, 'WAITING_CONFIRMATION'),
        R('bia', 20, 'PENDING'),
        R('men', 80, 'PAID', { isMonthly: true }),
        R('men2', 80, 'PENDING', { isMonthly: true }),
      ],
    },
  ];
  const cash = buildMonthlyCash(editions);
  assert.equal(cash.totals.received, 100); // ana 20 + mensalidade 80
  assert.equal(cash.totals.waiting, 20);
  assert.equal(cash.totals.pending, 120); // bia 40 + men2 80
  assert.equal(cash.totals.expected, 240);
  assert.equal(cash.totals.paidPct, 42);
  assert.equal(cash.monthly.members.length, 2);
  assert.equal(cash.monthly.paidCount, 1);
  assert.deepEqual(
    cash.debtors.map((d) => [d.key, d.amount, d.waiting, d.items.length]),
    [
      ['men2', 80, 0, 1],
      ['bia', 40, 0, 2],
      ['ana', 0, 20, 1],
    ]
  );
  assert.deepEqual(cash.editions.map((e) => [e.id, e.received, e.open, e.players]), [
    ['e1', 20, 20, 5],
    ['e2', 0, 40, 4],
  ]);
});

const L = (key: string, s: Partial<StatLine>): StatLine => ({
  key,
  name: key,
  photoUrl: null,
  userId: key,
  games: 0,
  goals: 0,
  assists: 0,
  ownGoals: 0,
  wins: 0,
  mvps: 0,
  ...s,
});

test('premios da temporada pegam o maior e aceitam empate', () => {
  const awards = buildSeasonAwards([
    L('a', { games: 5, goals: 9, assists: 2, mvps: 1, wins: 7 }),
    L('b', { games: 5, goals: 9, assists: 4, wins: 3 }),
    L('c', { games: 3, goals: 1 }),
  ]);
  const byKind = Object.fromEntries(awards.map((a) => [a.kind, a]));
  assert.deepEqual(byKind.TOP_SCORER.winners.map((w) => w.key), ['a', 'b']);
  assert.equal(byKind.TOP_SCORER.unit, 'gols');
  assert.equal(byKind.TOP_ASSISTS.winners[0].key, 'b');
  assert.equal(byKind.MVP.unit, 'MVP');
  assert.deepEqual(byKind.IRON_MAN.winners.map((w) => w.key), ['a', 'b']);
  assert.equal(buildSeasonAwards([L('x', { games: 0 })]).length, 0);
});

test('nivel: sem historico e media; organizador pesa mais', () => {
  assert.equal(skillFromHistory(null), 3);
  const craque = skillFromHistory({ games: 8, goals: 40, assists: 16, wins: 30, mvps: 4 });
  const fraco = skillFromHistory({ games: 8, goals: 0, assists: 0, wins: 8, mvps: 0 });
  const medio = skillFromHistory({ games: 8, goals: 12, assists: 8, wins: 16, mvps: 0 });
  assert.ok(medio > 2.3 && medio < 3.3, `medio ${medio}`);
  assert.ok(craque > 4.5, `craque ${craque}`);
  assert.ok(fraco < 1.5, `fraco ${fraco}`);
  // 1 jogo so mexe pouco na nota
  const umJogo = skillFromHistory({ games: 1, goals: 4, assists: 0, wins: 1, mvps: 1 });
  assert.ok(umJogo > 3 && umJogo < 3.6, `um jogo ${umJogo}`);
  assert.equal(combinedSkill(5, null), 4.3);
});

test('sorteio equilibrado deixa times com nivel e tamanho parecidos', () => {
  const skills = [5, 5, 4.6, 4.2, 3.5, 3.2, 3, 2.6, 2.2, 1.8, 1.5, 1];
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const { teams, totals } = balanceBySkill(skills, (s) => s, 2, 6, rng);
  assert.deepEqual(teams.map((t) => t.length), [6, 6]);
  assert.ok(Math.abs(totals[0] - totals[1]) <= 1.2, `totais ${totals}`);
  // dois craques nao ficam juntos
  assert.ok(!(teams[0].filter((s) => s === 5).length === 2 || teams[1].filter((s) => s === 5).length === 2));

  const three = balanceBySkill(skills.slice(0, 8), (s) => s, 3, 5, rng);
  assert.deepEqual(three.teams.map((t) => t.length).sort(), [2, 3, 3]);
});

test('nivel: defesa (sem sofrer gol e saldo) sobe a nota de quem joga atras', () => {
  const zagueiro = skillFromHistory({ games: 6, goals: 0, assists: 1, wins: 12, mvps: 0, matches: 30, cleanSheets: 14, plusMinus: 20 });
  const igualSemDefesa = skillFromHistory({ games: 6, goals: 0, assists: 1, wins: 12, mvps: 0 });
  assert.ok(zagueiro > igualSemDefesa + 0.4, `${zagueiro} vs ${igualSemDefesa}`);
  const vazado = skillFromHistory({ games: 6, goals: 0, assists: 1, wins: 12, mvps: 0, matches: 30, cleanSheets: 0, plusMinus: -40 });
  assert.ok(vazado < igualSemDefesa, `${vazado} vs ${igualSemDefesa}`);
});
