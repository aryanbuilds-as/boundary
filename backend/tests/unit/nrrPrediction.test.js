import { describe, test, expect } from '@jest/globals';
import {
  calculateAggregateNrr,
  getEffectiveNrrBalls,
  computeManualMatchNrr,
} from '../../src/services/statistics/netRunRateService.js';
import { computePointsTable, sortStandingsRows } from '../../src/services/statistics/pointsTableService.js';
import { simulateHypotheticalMatch } from '../../src/services/statistics/tournamentRankingSimulationService.js';
import {
  predictChaseScenarios,
  predictBattingFirstScenarios,
} from '../../src/services/statistics/nrrPredictionService.js';

describe('NRR Service, Points Table, Simulation & Prediction Engine', () => {
  test('aggregates runs and integer legal balls (never averages match NRRs)', () => {
    // Match 1: 100 in 60b vs 90 in 60b (+1.000)
    // Match 2: 200 in 120b vs 140 in 120b (+3.000)
    // Average of match NRRs would be +2.000, but true aggregate = (300/30) - (230/30) = +2.333!
    const res = calculateAggregateNrr({
      runsScored: 300,
      ballsFacedForNrr: 180,
      runsConceded: 230,
      ballsBowledForNrr: 180,
    });
    expect(res.nrr).toBe(2.333);
    expect(res.nrr).not.toBe(2.0);
  });

  test('uses full quota on all-out innings and actual balls on successful chase', () => {
    expect(getEffectiveNrrBalls({ legalBalls: 78, quotaOvers: 20, isAllOut: true })).toBe(120);
    expect(getEffectiveNrrBalls({ legalBalls: 78, quotaOvers: 15, isAllOut: true })).toBe(90); // shortened quota
    expect(getEffectiveNrrBalls({ legalBalls: 97, quotaOvers: 20, isAllOut: false })).toBe(97); // 16.1 ov
  });

  test('excludes super overs (inningsNumber > 2) from official NRR', () => {
    const teams = [
      { _id: 'A', name: 'Alpha', shortName: 'ALP' },
      { _id: 'B', name: 'Beta', shortName: 'BET' },
    ];
    const matches = [
      { _id: 'm1', teamAId: 'A', teamBId: 'B', status: 'COMPLETED', oversPerInnings: 20, result: { type: 'WIN_BY_RUNS', winnerTeamId: 'A' } },
    ];
    const inningsByMatch = new Map([
      [
        'm1',
        [
          { inningsNumber: 1, battingTeamId: 'A', bowlingTeamId: 'B', oversLimit: 20, totalRuns: 160, legalBalls: 120, wickets: 5, maxWickets: 10 },
          { inningsNumber: 2, battingTeamId: 'B', bowlingTeamId: 'A', oversLimit: 20, totalRuns: 140, legalBalls: 120, wickets: 7, maxWickets: 10 },
          // Super over MUST be excluded
          { inningsNumber: 3, battingTeamId: 'A', bowlingTeamId: 'B', oversLimit: 1, totalRuns: 24, legalBalls: 6, wickets: 0, maxWickets: 2 },
        ],
      ],
    ]);
    const table = computePointsTable({ teams, matches, inningsByMatch });
    expect(table[0].runsScored).toBe(160);
    expect(table[0].ballsFacedForNrr).toBe(120);
    expect(table[0].nrr).toBe(1);
  });

  test('ranks using FULL-PRECISION NRR even when rounded 3dp values match', () => {
    const rows = [
      { teamId: 't1', teamName: 'Alpha', points: 4, won: 2, nrr: 0.5, nrrRaw: 0.5001 },
      { teamId: 't2', teamName: 'Beta', points: 4, won: 2, nrr: 0.5, nrrRaw: 0.5004 },
    ];
    const sorted = sortStandingsRows(rows, ['POINTS', 'NRR']);
    expect(sorted[0].teamId).toBe('t2');
    expect(sorted[1].teamId).toBe('t1');
  });

  test('simulation updates BOTH teams, respects configured tie-breaks, and does NOT mutate input standings', () => {
    const original = [
      { position: 1, teamId: 'A', teamName: 'Alpha', shortName: 'ALP', played: 2, won: 1, lost: 1, tied: 0, noResult: 0, points: 2, runsScored: 320, ballsFacedForNrr: 240, runsConceded: 300, ballsBowledForNrr: 240, nrrRaw: 0.5, nrr: 0.5 },
      { position: 2, teamId: 'B', teamName: 'Beta', shortName: 'BET', played: 2, won: 1, lost: 1, tied: 0, noResult: 0, points: 2, runsScored: 300, ballsFacedForNrr: 240, runsConceded: 320, ballsBowledForNrr: 240, nrrRaw: -0.5, nrr: -0.5 },
    ];
    const snapshot = JSON.stringify(original);

    const sim = simulateHypotheticalMatch({
      currentStandings: original,
      teamId: 'B',
      opponentTeamId: 'A',
      teamRunsScored: 161,
      teamBallsFaced: 90,
      opponentRunsScored: 160,
      opponentBallsFaced: 120,
      pointsSystem: { win: 2, loss: 0, tie: 1, noResult: 1 },
      tieBreakRules: ['POINTS', 'NRR'],
    });

    expect(JSON.stringify(original)).toBe(snapshot); // immutable
    expect(sim.teamSummary.currentPosition).toBe(2);
    expect(sim.teamSummary.projectedPosition).toBe(1);
    expect(sim.teamSummary.teamsOvertaken.map((t) => t.teamId)).toEqual(['A']);
    expect(sim.projectedTable.find((r) => r.teamId === 'A').lost).toBe(2);
  });

  test('chase prediction finds latest qualifying ball and detects mathematically impossible goal', () => {
    const standings = [
      { position: 1, teamId: 'L', teamName: 'Leader', shortName: 'LDR', played: 2, won: 2, lost: 0, tied: 0, noResult: 0, points: 4, runsScored: 360, ballsFacedForNrr: 240, runsConceded: 280, ballsBowledForNrr: 240, nrrRaw: 2.0, nrr: 2.0 },
      { position: 2, teamId: 'C', teamName: 'Chaser', shortName: 'CHS', played: 1, won: 1, lost: 0, tied: 0, noResult: 0, points: 2, runsScored: 160, ballsFacedForNrr: 120, runsConceded: 150, ballsBowledForNrr: 120, nrrRaw: 0.25, nrr: 0.25 },
      { position: 3, teamId: 'U', teamName: 'Underdog', shortName: 'UDG', played: 2, won: 0, lost: 2, tied: 0, noResult: 0, points: 0, runsScored: 200, ballsFacedForNrr: 240, runsConceded: 350, ballsBowledForNrr: 240, nrrRaw: -3.75, nrr: -3.75 },
    ];

    const achievable = predictChaseScenarios({
      currentStandings: standings,
      teamId: 'C',
      targetRuns: 151,
      oversQuota: 20,
      goalType: 'REACH_POSITION',
      targetPosition: 1,
    });
    expect(achievable.achievable).toBe(true);
    expect(achievable.latestQualifyingChase.ballsFaced).toBeLessThanOrEqual(achievable.latestWinningChase.ballsFaced);

    const impossible = predictChaseScenarios({
      currentStandings: standings,
      teamId: 'U',
      targetRuns: 151,
      oversQuota: 20,
      goalType: 'REACH_POSITION',
      targetPosition: 1,
    });
    expect(impossible.achievable).toBe(false); // 2 pts cannot overtake 4 pts leader
  });

  test('batting-first prediction computes max opponent score for goal', () => {
    const standings = [
      { position: 1, teamId: 'A', teamName: 'Alpha', shortName: 'ALP', played: 1, won: 1, lost: 0, tied: 0, noResult: 0, points: 2, runsScored: 180, ballsFacedForNrr: 120, runsConceded: 150, ballsBowledForNrr: 120, nrrRaw: 0.75, nrr: 0.75 },
      { position: 2, teamId: 'B', teamName: 'Beta', shortName: 'BET', played: 1, won: 1, lost: 0, tied: 0, noResult: 0, points: 2, runsScored: 160, ballsFacedForNrr: 120, runsConceded: 155, ballsBowledForNrr: 120, nrrRaw: 0.125, nrr: 0.125 },
    ];
    const res = predictBattingFirstScenarios({
      currentStandings: standings,
      teamId: 'B',
      oversQuota: 20,
      firstInningsScore: 170,
      goalType: 'REACH_POSITION',
      targetPosition: 1,
    });
    expect(res.achievable).toBe(true);
    expect(res.maxOpponentScoreQualifying.winMarginRuns).toBeGreaterThan(0);
  });

  test('manual NRR calculator preserves isolation and reports match contribution', () => {
    const res = computeManualMatchNrr({
      existing: { runsScored: 160, ballsFacedForNrr: 120, runsConceded: 150, ballsBowledForNrr: 120 },
      quotaOvers: 20,
      teamRunsScored: 180,
      teamBallsFaced: 100,
      teamAllOut: true, // must use 120 balls
      opponentRunsScored: 140,
      opponentBallsFaced: 120,
      opponentAllOut: false,
    });
    expect(res.isSimulation).toBe(true);
    expect(res.matchContribution.teamBallsUsedForNrr).toBe(120);
    expect(res.after.nrr).toBeGreaterThan(res.before.nrr);
  });
});
