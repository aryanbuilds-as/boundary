import { describe, test, expect } from '@jest/globals';
import { calculateMatchMvp, computeDeliveryPressureIndex } from '../../src/services/statistics/mvpService.js';

const teamMetaMap = {
  W: { name: 'Winners', shortName: 'WIN' },
  L: { name: 'Losers', shortName: 'LOS' },
};

const playerMetaMap = {
  pW1: { fullName: 'Winner Star', teamId: 'W' },
  pW2: { fullName: 'Winner Bowler', teamId: 'W' },
  pL1: { fullName: 'Loser Hero', teamId: 'L' },
  pL2: { fullName: 'Loser Fielder', teamId: 'L' },
};

describe('Cricket MVP Formula v1.0', () => {
  test('pressure index is bounded [0, 1] and falls back to 0 when context missing', () => {
    expect(computeDeliveryPressureIndex(null)).toBe(0);
    const pHigh = computeDeliveryPressureIndex({ runs: 100, wickets: 8, legalBalls: 108, targetRuns: 170, oversLimit: 20 });
    expect(pHigh).toBeGreaterThan(0.5);
    expect(pHigh).toBeLessThanOrEqual(1);
  });

  test('calculates batting SR bonus floor/cap, bowling econ bonus floor/cap, and fielding points without overlap', () => {
    const innings = [
      { _id: 'i1', inningsNumber: 1, battingTeamId: 'L', bowlingTeamId: 'W' },
      { _id: 'i2', inningsNumber: 2, battingTeamId: 'W', bowlingTeamId: 'L' },
    ];
    const deliveries = [
      // pL1 hits 6 sixes off 6 balls (SR = 600 -> capped at +3)
      ...Array.from({ length: 6 }, (_, i) => ({
        inningsId: 'i1', sequenceNumber: i + 1, overNumber: 0, ballInOver: i + 1,
        strikerId: 'pL1', nonStrikerId: 'pL2', bowlerId: 'pW2',
        batterRuns: 6, totalRuns: 6, isLegalDelivery: true, isBoundarySix: true,
        extras: {}, contextBefore: null,
      })),
      // pW1 scores 0 off 6 balls (SR = 0 -> floored at 0, NO negative batting penalty), bowler gets maiden
      ...Array.from({ length: 5 }, (_, i) => ({
        inningsId: 'i2', sequenceNumber: i + 1, overNumber: 0, ballInOver: i + 1,
        strikerId: 'pW1', nonStrikerId: 'pW2', bowlerId: 'pL1',
        batterRuns: 0, totalRuns: 0, isLegalDelivery: true,
        extras: {}, contextBefore: null,
      })),
      // Direct hit run-out by pL2 (4 pts, NOT credited to bowler)
      {
        inningsId: 'i2', sequenceNumber: 6, overNumber: 0, ballInOver: 6,
        strikerId: 'pW1', nonStrikerId: 'pW2', bowlerId: 'pL1',
        batterRuns: 0, totalRuns: 0, isLegalDelivery: true,
        extras: {}, contextBefore: null,
        wicket: { type: 'RUN_OUT', dismissedPlayerId: 'pW1', fielderId: 'pL2', isDirectHit: true, bowlerCreditedWicket: false },
      },
    ];

    const res = calculateMatchMvp({
      matchStatus: 'COMPLETED',
      format: 'T20',
      winningTeamId: 'W',
      innings,
      deliveries,
      playerMetaMap,
      teamMetaMap,
      eligiblePlayerIds: [
        { playerId: 'pW1', teamId: 'W' },
        { playerId: 'pW2', teamId: 'W' },
        { playerId: 'pL1', teamId: 'L' },
        { playerId: 'pL2', teamId: 'L' },
      ],
    });

    const pL1 = res.playerScores.find((p) => p.playerId === 'pL1');
    expect(pL1.components.strikeRateBonus).toBe(3); // capped
    expect(pL1.bowling.wickets).toBe(0); // run-out NOT credited to bowler
    expect(pL1.bowling.maidens).toBe(1);

    const pW1 = res.playerScores.find((p) => p.playerId === 'pW1');
    expect(pW1.components.strikeRateBonus).toBe(0); // floored

    const pL2 = res.playerScores.find((p) => p.playerId === 'pL2');
    expect(pL2.fielding.runOutsDirect).toBe(1);
    expect(pL2.components.fieldingBase).toBe(4);
  });

  test('applies winning-team preference when winning player is in top 3 (even if loser is #1)', () => {
    const innings = [
      { _id: 'i1', inningsNumber: 1, battingTeamId: 'L', bowlingTeamId: 'W' },
    ];
    const deliveries = [
      // Loser scores 18 off 6 balls
      { inningsId: 'i1', sequenceNumber: 1, overNumber: 0, ballInOver: 1, strikerId: 'pL1', nonStrikerId: 'pL2', bowlerId: 'pW2', batterRuns: 6, totalRuns: 6, isLegalDelivery: true, isBoundarySix: true, extras: {} },
      { inningsId: 'i1', sequenceNumber: 2, overNumber: 0, ballInOver: 2, strikerId: 'pL1', nonStrikerId: 'pL2', bowlerId: 'pW2', batterRuns: 6, totalRuns: 6, isLegalDelivery: true, isBoundarySix: true, extras: {} },
      // Winner bowler takes 1 wicket + catch by pW1
      { inningsId: 'i1', sequenceNumber: 3, overNumber: 0, ballInOver: 3, strikerId: 'pL1', nonStrikerId: 'pL2', bowlerId: 'pW2', batterRuns: 0, totalRuns: 0, isLegalDelivery: true, extras: {}, wicket: { type: 'CAUGHT', dismissedPlayerId: 'pL1', fielderId: 'pW1', bowlerCreditedWicket: true } },
    ];

    const res = calculateMatchMvp({
      matchStatus: 'COMPLETED',
      format: 'T20',
      winningTeamId: 'W',
      innings,
      deliveries,
      playerMetaMap,
      teamMetaMap,
      eligiblePlayerIds: [{ playerId: 'pW1', teamId: 'W' }, { playerId: 'pW2', teamId: 'W' }, { playerId: 'pL1', teamId: 'L' }, { playerId: 'pL2', teamId: 'L' }],
    });

    // pL1 is #1 overall (batting + SR cap), while pW1 (catch = 2.0) and pW2 (1 wkt + econ floor -2 = 1.55) are in top 3.
    // Winning-team preference must select pW1 (highest-ranked winning-team player in top 3).
    expect(res.topThree[0].playerId).toBe('pL1');
    expect(res.systemGeneratedWinnerId).toBe('pW1');
    expect(res.selectionRuleApplied).toBe('WINNING_TEAM_PREFERENCE_TOP_THREE');
  });

  test('returns UNAVAILABLE for abandoned match with no fabricated winner', () => {
    const res = calculateMatchMvp({
      matchStatus: 'ABANDONED',
      format: 'T20',
      winningTeamId: null,
      innings: [],
      deliveries: [],
      playerMetaMap,
      teamMetaMap,
    });
    expect(res.status).toBe('UNAVAILABLE');
    expect(res.systemGeneratedWinnerId).toBeNull();
  });

  test('returns PROVISIONAL while match is LIVE', () => {
    const res = calculateMatchMvp({
      matchStatus: 'LIVE',
      format: 'T20',
      innings: [{ _id: 'i1', inningsNumber: 1, battingTeamId: 'W', bowlingTeamId: 'L' }],
      deliveries: [{ inningsId: 'i1', sequenceNumber: 1, overNumber: 0, ballInOver: 1, strikerId: 'pW1', nonStrikerId: 'pW2', bowlerId: 'pL1', batterRuns: 4, totalRuns: 4, isLegalDelivery: true, isBoundaryFour: true, extras: {} }],
      playerMetaMap,
      teamMetaMap,
    });
    expect(res.status).toBe('PROVISIONAL');
    expect(res.systemGeneratedWinnerId).toBeNull();
    expect(res.topThree[0].playerId).toBe('pW1');
  });
});
