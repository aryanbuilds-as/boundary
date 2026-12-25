import { describe, test, expect } from '@jest/globals';
import { computePointsTable } from '../../src/services/statistics/pointsTableService.js';

describe('Points Table & NRR', () => {
  test('uses FULL overs quota for NRR when a team is ALL OUT', () => {
    const teams = [
      { _id: 'tA', name: 'Alpha', shortName: 'ALP' },
      { _id: 'tB', name: 'Beta', shortName: 'BET' },
    ];
    const matches = [
      {
        _id: 'm1',
        teamAId: 'tA',
        teamBId: 'tB',
        status: 'COMPLETED',
        oversPerInnings: 20,
        result: { type: 'WIN_BY_RUNS', winnerTeamId: 'tA' },
      },
    ];
    const inningsByMatch = new Map([
      [
        'm1',
        [
          { inningsNumber: 1, battingTeamId: 'tA', bowlingTeamId: 'tB', oversLimit: 20, totalRuns: 160, legalBalls: 120, wickets: 5, maxWickets: 10, completionReason: 'OVERS_COMPLETED' },
          // Beta all out in 10 overs for 100 -> NRR must use FULL 20 overs (120 balls), so rate = 5.00, NOT 10.00!
          { inningsNumber: 2, battingTeamId: 'tB', bowlingTeamId: 'tA', oversLimit: 20, totalRuns: 100, legalBalls: 60, wickets: 10, maxWickets: 10, completionReason: 'ALL_OUT' },
        ],
      ],
    ]);

    const table = computePointsTable({ teams, matches, inningsByMatch });
    expect(table[0]).toMatchObject({ teamId: 'tA', won: 1, points: 2, nrr: 3 });
    expect(table[1]).toMatchObject({ teamId: 'tB', lost: 1, points: 0, nrr: -3 });
  });
});
