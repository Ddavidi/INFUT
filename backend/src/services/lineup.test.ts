// Testes da selecao da pelada (escalacao votada): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTeamOfTheDay, lineupFormation, lineupSizeFor, LineupCandidate, parseLineupVote } from './insights';

const C = (id: string, s: Partial<LineupCandidate> = {}): LineupCandidate => ({
  id,
  name: id,
  photoUrl: null,
  goals: 0,
  assists: 0,
  wins: 0,
  ownGoals: 0,
  mvpVotes: 0,
  ...s,
});

test('tamanho e formacao da selecao', () => {
  assert.equal(lineupSizeFor(5), 5);
  assert.equal(lineupSizeFor(1), 3);
  assert.equal(lineupSizeFor(11), 10);
  assert.equal(lineupSizeFor(null), 5);
  for (let n = 3; n <= 10; n++) assert.equal(lineupFormation(n).reduce((a, b) => a + b, 0), n);
});

test('mais votados entram; empate pelas estatisticas', () => {
  const cands = [
    C('gk1'), C('gk2', { wins: 3 }),
    C('a', { goals: 5 }), C('b', { goals: 2 }), C('c', { goals: 2, assists: 3 }), C('d'), C('e', { ownGoals: 2 }), C('f'),
  ];
  const votes = [
    { goalkeeperId: 'gk1', lineIds: ['a', 'b', 'c'] },
    { goalkeeperId: 'gk2', lineIds: ['a', 'd', 'e'] },
    { goalkeeperId: 'gk1', lineIds: ['a', 'b', 'f'] },
    { goalkeeperId: 'gk2', lineIds: ['c', 'd', 'e'] },
  ];
  const r = buildTeamOfTheDay(votes, cands, 3);
  assert.equal(r.voters, 4);
  // gk1 e gk2 com 2 votos: gk2 tem mais vitorias
  assert.equal(r.goalkeeper?.id, 'gk2');
  // a=3 votos; b,c,d,e=2; c ganha de b por assistencias (mesmos gols); b ganha de d/e por gols
  assert.deepEqual(r.line.map((p) => [p.id, p.votes]), [['a', 3], ['c', 2], ['b', 2]]);
});

test('ignora jogador que nao esta na pelada e goleiro repetido na linha', () => {
  const r = buildTeamOfTheDay(
    [{ goalkeeperId: 'x', lineIds: ['x', 'a', 'fantasma'] }],
    [C('x'), C('a')],
    5
  );
  assert.equal(r.goalkeeper?.id, 'x');
  assert.deepEqual(r.line.map((p) => p.id), ['a']);
});

test('quem e goleiro mais votado nao aparece tambem na linha', () => {
  const r = buildTeamOfTheDay(
    [
      { goalkeeperId: 'a', lineIds: ['b', 'c', 'd'] },
      { goalkeeperId: 'z', lineIds: ['a', 'b', 'c'] },
      { goalkeeperId: 'a', lineIds: ['b', 'c', 'd'] },
    ],
    [C('a'), C('b'), C('c'), C('d'), C('z')],
    3
  );
  assert.equal(r.goalkeeper?.id, 'a');
  assert.ok(!r.line.some((p) => p.id === 'a'));
});

test('voto salvo invalido vira null', () => {
  assert.equal(parseLineupVote('x'), null);
  assert.equal(parseLineupVote(null), null);
  assert.deepEqual(parseLineupVote('{"goalkeeperId":"g","lineIds":["a",2]}'), { goalkeeperId: 'g', lineIds: ['a'] });
});

test('xerife do dia e zaga ficam com quem teve mais votos na defesa', () => {
  const cands = [C('gk'), C('z1', { goals: 0 }), C('z2'), C('a1', { goals: 4 }), C('a2', { goals: 2 })];
  const r = buildTeamOfTheDay(
    [
      { goalkeeperId: 'gk', lineIds: ['z1', 'z2', 'a1'], defenseIds: ['z1', 'z2'] },
      { goalkeeperId: 'gk', lineIds: ['z1', 'a1', 'a2'], defenseIds: ['z1', 'a2'] },
      { goalkeeperId: 'gk', lineIds: ['a1', 'z1', 'z2'], defenseIds: ['z2'] },
    ],
    cands,
    3,
    2
  );
  assert.equal(r.sheriff?.id, 'z1'); // z1 e z2 com 2 votos de zaga; z1 tem mais votos no total
  assert.deepEqual(r.line.map((p) => p.id), ['a1', 'z1', 'z2']);
  // zaga primeiro (defesa -> ataque), mais votado na frente
  assert.deepEqual(r.lineBySlot.map((p) => p.id), ['z1', 'z2', 'a1']);
});
