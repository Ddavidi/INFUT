import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildAthleteMetrics } from './user.service';

describe('buildAthleteMetrics', () => {
  it('does not count OPEN or IN_PROGRESS peladas as played games', () => {
    const metrics = buildAthleteMetrics(
      [
        { id: '1', status: 'CONFIRMED', goals: 0, assists: 0, wins: 0, attendanceStatus: 'PENDING', pelada: { status: 'OPEN' } },
        { id: '2', status: 'CONFIRMED', goals: 1, assists: 0, wins: 0, attendanceStatus: 'PENDING', pelada: { status: 'IN_PROGRESS' } },
      ],
      0,
      0,
      1
    );

    assert.equal(metrics.totalGames, 0);
    assert.equal(metrics.noShows, 0);
    assert.equal(metrics.attendanceRate, 100);
  });

  it('counts only FINISHED peladas where the player was CONFIRMED and did not NO_SHOW', () => {
    const metrics = buildAthleteMetrics(
      [
        { id: '1', status: 'CONFIRMED', goals: 2, assists: 1, wins: 1, attendanceStatus: 'PRESENT', pelada: { status: 'FINISHED' } },
        { id: '2', status: 'CONFIRMED', goals: 0, assists: 0, wins: 0, attendanceStatus: 'NO_SHOW', pelada: { status: 'FINISHED' } },
        { id: '3', status: 'DECLINED', goals: 0, assists: 0, wins: 0, attendanceStatus: 'PENDING', pelada: { status: 'FINISHED' } },
        { id: '4', status: 'CONFIRMED', goals: 0, assists: 0, wins: 0, attendanceStatus: 'PENDING', pelada: { status: 'OPEN' } },
      ],
      3,
      1,
      2
    );

    assert.equal(metrics.totalGames, 1);
    assert.equal(metrics.noShows, 1);
    assert.equal(metrics.attendanceRate, 50);
    assert.equal(metrics.totalGoals, 2);
    assert.equal(metrics.totalAssists, 1);
    assert.equal(metrics.totalWins, 1);
    assert.equal(metrics.mvpVotes, 3);
    assert.equal(metrics.goalkeeperVotes, 1);
    assert.equal(metrics.organizedCount, 2);
  });
});
