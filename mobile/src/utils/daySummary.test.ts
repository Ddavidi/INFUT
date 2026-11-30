// Testes do resumo do dia (card do WhatsApp): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDaySummary } from './daySummary';

const player = (id: string, name: string, goals: number, assists: number, status = 'CONFIRMED') =>
  ({ id, displayName: name, status, goals, assists, user: { photoUrl: `data:${id}` } }) as any;

const base = {
  title: 'Quinta do Society',
  dateTime: '2026-11-26T22:00:00.000Z',
  inviteCode: 'QUINTA',
  gameConfig: { teamColors: { 'Time Azul': '#2563EB' }, teamNames: ['Time Azul', 'Time Vermelho'] } as any,
  players: [
    player('a', 'Ana Souza', 3, 1),
    player('b', 'Bruno Lima', 3, 4),
    player('c', 'Caio Reis', 1, 0),
    player('d', 'Davi Fora', 9, 9, 'DECLINED'),
  ],
  matches: [
    { id: '1', teamAName: 'Time Azul', teamBName: 'Time Vermelho', scoreA: 2, scoreB: 1, winner: 'Time Azul', finishedAt: '' },
    { id: '2', teamAName: 'Time Azul', teamBName: 'Time Verde', scoreA: 1, scoreB: 1, winner: 'EMPATE', finishedAt: '' },
    { id: '3', teamAName: 'Time Verde', teamBName: 'Time Azul', scoreA: 0, scoreB: 3, winner: 'Time Azul', finishedAt: '' },
  ],
  mvpRanking: [{ playerId: 'b', displayName: 'Bruno Lima', votes: 5 }],
};

test('resumo pega MVP so com votacao encerrada, artilheiro empatado e time do dia', () => {
  const open = buildDaySummary({ ...base, votingStatus: 'OPEN' } as any);
  assert.equal(open.mvp, null);

  const s = buildDaySummary({ ...base, votingStatus: 'CLOSED' } as any);
  assert.equal(s.mvp?.name, 'Bruno Lima');
  assert.equal(s.mvp?.photoUrl, 'data:b');
  assert.equal(s.topScorer?.name, 'Ana e Bruno'); // empate em 3, quem nao foi nao conta
  assert.equal(s.topScorer?.photoUrl, null);
  assert.equal(s.topAssist?.name, 'Bruno Lima');
  assert.equal(s.topAssist?.value, 4);
  assert.deepEqual(s.teamOfDay && [s.teamOfDay.name, s.teamOfDay.wins, s.teamOfDay.color], ['Time Azul', 2, '#2563EB']);
  assert.equal(s.totalGoals, 8);
  assert.equal(s.matchesCount, 3);
  assert.match(s.dateLabel, /\/11\/2026$/);
});

test('sem jogos nao inventa destaque', () => {
  const s = buildDaySummary({ ...base, players: [], matches: [], mvpRanking: [], votingStatus: 'CLOSED' } as any);
  assert.equal(s.topScorer, null);
  assert.equal(s.teamOfDay, null);
  assert.equal(s.mvp, null);
  assert.equal(s.totalGoals, 0);
});

test('selecao da semana entra no card so com a votacao encerrada', () => {
  const lineup = {
    size: 4,
    formation: [2, 2],
    votesCount: 3,
    myVote: null,
    teamOfTheDay: {
      voters: 3,
      goalkeeper: { id: 'g', name: 'Goleiro Paredao', photoUrl: null, votes: 3, goals: 0, assists: 0, wins: 0 },
      line: [
        { id: 'a', name: 'Ana Souza', photoUrl: null, votes: 3, goals: 0, assists: 0, wins: 0 },
        { id: 'b', name: 'Bruno Lima', photoUrl: null, votes: 2, goals: 0, assists: 0, wins: 0 },
      ],
      lineBySlot: [
        { id: 'b', name: 'Bruno Lima', photoUrl: null, votes: 2, goals: 0, assists: 0, wins: 0 },
        { id: 'a', name: 'Ana Souza', photoUrl: null, votes: 3, goals: 0, assists: 0, wins: 0 },
      ],
    },
  };
  const open = buildDaySummary({ ...base, votingStatus: 'OPEN', lineup } as any);
  assert.equal(open.lineup, null);
  const closed = buildDaySummary({ ...base, votingStatus: 'CLOSED', lineup } as any);
  assert.equal(closed.lineup?.goalkeeper?.name, 'Goleiro Paredao');
  assert.deepEqual(closed.lineup?.formation, [2, 2]);
  assert.deepEqual(closed.lineup?.line.map((p) => p?.name ?? null), ['Bruno Lima', 'Ana Souza', null, null]);
});
