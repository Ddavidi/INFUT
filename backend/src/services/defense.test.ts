// Testes das estatisticas de defesa: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defenseStatsFromMatches } from './insights';

test('jogos sem sofrer gol, gols sofridos, saldo e invencibilidade', () => {
  const m = (a: string[], b: string[], sa: number, sb: number, gks: string[] = []) => ({
    teamAPlayerIds: a,
    teamBPlayerIds: b,
    scoreA: sa,
    scoreB: sb,
    goalkeeperIds: gks,
  });
  const stats = defenseStatsFromMatches([
    m(['gk1', 'zag', 'ata'], ['gk2', 'x'], 2, 0, ['gk1', 'gk2']), // A vence sem sofrer
    m(['gk1', 'zag', 'ata'], ['gk2', 'y'], 1, 1, ['gk1', 'gk2']), // empate
    m(['gk1', 'zag'], ['gk2', 'ata'], 0, 3, ['gk1', 'gk2']), // ata trocou de time; A perde
    { scoreA: 5, scoreB: 0 }, // partida antiga sem escalacao: ignorada
  ]);
  const zag = stats.get('zag')!;
  assert.deepEqual(
    [zag.matches, zag.cleanSheets, zag.goalsConceded, zag.plusMinus, zag.bestUnbeaten],
    [3, 1, 4, -1, 2]
  );
  const gk1 = stats.get('gk1')!;
  assert.deepEqual([gk1.gkMatches, gk1.gkCleanSheets], [3, 1]);
  const gk2 = stats.get('gk2')!;
  assert.deepEqual([gk2.cleanSheets, gk2.gkCleanSheets, gk2.plusMinus], [1, 1, 1]);
  const ata = stats.get('ata')!;
  assert.deepEqual([ata.matches, ata.cleanSheets, ata.plusMinus, ata.bestUnbeaten], [3, 2, 5, 3]);
  assert.equal(stats.has('ninguem'), false);
});
