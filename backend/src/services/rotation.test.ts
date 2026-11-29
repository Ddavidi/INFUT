// Testes das regras de rotacao e goleiro (sem banco): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignImprovisedGoalkeepers,
  buildRotationRecord,
  rotateWinnerAtLimit,
  RotationPlayer,
  RotationState,
} from './rotation';

const P = (id: string, gk = false): RotationPlayer => ({ id, name: id, position: null, isGoalkeeper: gk });
const ids = (list: RotationPlayer[]) => list.map((p) => p.id);

test('limite de vitorias: time inteiro sai e entram os 5 primeiros da fila, na ordem', () => {
  for (let run = 0; run < 20; run++) {
    const r = rotateWinnerAtLimit({
      leavingTeamPlayers: [P('GK1', true), P('w1'), P('w2'), P('w3'), P('w4'), P('w5')],
      waitingQueue: [P('q1'), P('q2'), P('q3'), P('q4'), P('q5'), P('q6'), P('q7')],
      lastLoserPool: [],
      perTeam: 5,
    });
    assert.deepEqual(ids(r.incomingTeamPlayers), ['GK1', 'q1', 'q2', 'q3', 'q4', 'q5']);
    assert.deepEqual(ids(r.waitingQueue), ['q6', 'q7']);
    assert.deepEqual(ids(r.lastLoserPool), ['w1', 'w2', 'w3', 'w4', 'w5']);
    assert.equal(r.keptFromLeavingTeam.length, 0);
    assert.equal(r.goalkeeperStayed?.id, 'GK1');
  }
});

test('limite de vitorias: fila curta completa com o perdedor anterior, sem sorteio', () => {
  const r = rotateWinnerAtLimit({
    leavingTeamPlayers: [P('w1'), P('w2'), P('w3'), P('w4'), P('w5')],
    waitingQueue: [P('q1'), P('q2')],
    lastLoserPool: [P('l1'), P('l2'), P('l3'), P('l4'), P('l5')],
    perTeam: 5,
  });
  assert.deepEqual(ids(r.incomingTeamPlayers), ['q1', 'q2', 'l1', 'l2', 'l3']);
  assert.deepEqual(ids(r.waitingQueue), ['l4', 'l5']);
});

test('limite de vitorias: sorteia entre os vencedores so quando falta gente fora', () => {
  const r = rotateWinnerAtLimit({
    leavingTeamPlayers: [P('w1'), P('w2'), P('w3'), P('w4'), P('w5')],
    waitingQueue: [P('q1'), P('q2'), P('q3')],
    lastLoserPool: [],
    perTeam: 5,
  });
  assert.deepEqual(ids(r.incomingTeamPlayers).slice(0, 3), ['q1', 'q2', 'q3']);
  assert.equal(r.keptFromLeavingTeam.length, 2);
  assert.equal(new Set([...ids(r.keptFromLeavingTeam), ...ids(r.lastLoserPool)]).size, 5);
});

test('goleiro so sai para outro goleiro', () => {
  const r = rotateWinnerAtLimit({
    leavingTeamPlayers: [P('GK1', true), P('w1'), P('w2')],
    waitingQueue: [P('q1'), P('GK2', true), P('q2')],
    lastLoserPool: [],
    perTeam: 2,
  });
  assert.deepEqual(ids(r.incomingTeamPlayers), ['GK2', 'q1', 'q2']);
  assert.deepEqual(ids(r.waitingQueue), ['GK1']);
  assert.equal(r.goalkeeperStayed, null);
});

test('time sem goleiro ganha um improvisado; time com goleiro nao', () => {
  const state: RotationState = {
    teams: [
      { name: 'A', players: [P('GK', true), P('a1'), P('a2')] },
      { name: 'B', players: [P('b1'), P('b2'), P('b3')] },
    ],
    waitingQueue: [{ ...P('q1'), improvisedGoalkeeper: true }],
    lastLoserPool: [],
  };
  assignImprovisedGoalkeepers(state, () => 0.5);
  assert.equal(state.teams[0].players.filter((p) => p.improvisedGoalkeeper).length, 0);
  assert.deepEqual(state.teams[1].players.filter((p) => p.improvisedGoalkeeper).map((p) => p.id), ['b2']);
  assert.equal(state.waitingQueue[0].improvisedGoalkeeper, undefined, 'quem esta na fila perde a marcacao');
});

test('o improvisado atual continua no gol enquanto estiver no time', () => {
  const state: RotationState = {
    teams: [{ name: 'B', players: [P('b1'), { ...P('b2'), improvisedGoalkeeper: true }, P('b3')] }],
    waitingQueue: [],
    lastLoserPool: [],
  };
  assignImprovisedGoalkeepers(state, () => 0);
  assert.deepEqual(state.teams[0].players.filter((p) => p.improvisedGoalkeeper).map((p) => p.id), ['b2']);
});

test('chegada de um goleiro de verdade cancela o improviso', () => {
  const state: RotationState = {
    teams: [{ name: 'B', players: [P('GK', true), { ...P('b2'), improvisedGoalkeeper: true }] }],
    waitingQueue: [],
    lastLoserPool: [],
  };
  assignImprovisedGoalkeepers(state);
  assert.equal(state.teams[0].players.some((p) => p.improvisedGoalkeeper), false);
});

test('registro da rotacao diz quem entrou, de onde, e quem saiu', () => {
  const before: RotationState = {
    teams: [
      { name: 'A', players: [P('a1'), P('a2')] },
      { name: 'B', players: [P('b1'), P('b2')] },
    ],
    waitingQueue: [P('q1')],
    lastLoserPool: [P('l1')],
  };
  const after: RotationState = {
    teams: [
      { name: 'A', players: [P('a1'), P('a2')] },
      { name: 'B', players: [P('q1'), P('l1')] },
    ],
    waitingQueue: [],
    lastLoserPool: [P('b1'), P('b2')],
  };
  const record = buildRotationRecord(before, after, 'A venceu');
  assert.equal(record.teams.length, 1, 'so o time que mudou aparece');
  assert.deepEqual(
    record.teams[0].entered.map((e) => [e.id, e.source]),
    [
      ['q1', 'QUEUE'],
      ['l1', 'POOL'],
    ]
  );
  assert.deepEqual(record.teams[0].left.map((p) => p.id), ['b1', 'b2']);
});
