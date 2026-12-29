import { describe, test, expect } from '@jest/globals';
import {
  normalizeDeliveryEvent,
  replayInningsState,
  computeMatchResult,
  shouldRotateStrike,
} from '../../src/services/scoring/scoringEngine.js';

const P = {
  s1: { fullName: 'Arjun Sharma' },
  s2: { fullName: 'Rohan Verma' },
  s3: { fullName: 'Dev Malhotra' },
  b1: { fullName: 'Karan Patel' },
  b2: { fullName: 'Aakash Iyer' },
  f1: { fullName: 'Neeraj Kulkarni' },
};

function makeSeq(events, initial = { strikerId: 's1', nonStrikerId: 's2', bowlerId: 'b1' }) {
  let seq = 0;
  let legal = 0;
  let striker = initial.strikerId;
  let nonStriker = initial.nonStrikerId;
  const bowler = initial.bowlerId;
  const list = [];

  for (const ev of events) {
    seq += 1;
    const norm = normalizeDeliveryEvent({ ...ev, strikerId: ev.strikerId || striker, nonStrikerId: ev.nonStrikerId || nonStriker, bowlerId: ev.bowlerId || bowler });
    const overNumber = Math.floor(legal / 6);
    const ballInOver = (legal % 6) + 1;
    list.push({
      _id: `d${seq}`,
      sequenceNumber: seq,
      overNumber,
      ballInOver,
      strikerId: ev.strikerId || striker,
      nonStrikerId: ev.nonStrikerId || nonStriker,
      bowlerId: ev.bowlerId || bowler,
      ...norm,
    });
    if (norm.isLegalDelivery) legal += 1;
    if (norm.wicket?.incomingBatterId) {
      if (norm.wicket.dismissedPlayerId === striker) striker = norm.wicket.incomingBatterId;
      else nonStriker = norm.wicket.incomingBatterId;
    }
    if (shouldRotateStrike(norm)) [striker, nonStriker] = [nonStriker, striker];
    if (norm.isLegalDelivery && legal % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  }
  return list;
}

describe('Scoring Engine (deterministic)', () => {
  test('handles dot ball, 1, 2, 3, 4, 6 and strike rotation correctly', () => {
    const deliveries = makeSeq([
      { batterRuns: 0 }, // dot
      { batterRuns: 1 }, // swap -> s2
      { batterRuns: 2 }, // s2 faces
      { batterRuns: 3 }, // swap -> s1
      { batterRuns: 4 }, // boundary 4
      { batterRuns: 6 }, // boundary 6, end of over swap -> s2
    ]);
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    expect(state.totalRuns).toBe(16);
    expect(state.legalBalls).toBe(6);
    expect(state.overs).toBe('1.0');
    expect(state.strikerId).toBe('s2');
    expect(state.scorecard.batting.find((b) => b.playerId === 's1')).toMatchObject({ runs: 11, balls: 4, fours: 1, sixes: 1 });
    expect(state.scorecard.batting.find((b) => b.playerId === 's2')).toMatchObject({ runs: 5, balls: 2 });
    expect(state.scorecard.bowling[0]).toMatchObject({ legalBalls: 6, overs: '1.0', runsConceded: 16, dots: 1, maidens: 0 });
  });

  test('handles wides, no-balls with batter runs, byes, and leg-byes', () => {
    const deliveries = makeSeq([
      { isWide: true },
      { isNoBall: true, batterRuns: 4 },
      { extras: { bye: 1 } },
      { extras: { legBye: 2 } },
    ]);
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    expect(state.totalRuns).toBe(9);
    expect(state.legalBalls).toBe(2);
    expect(state.extras).toMatchObject({ wide: 1, noBall: 1, bye: 1, legBye: 2, total: 5 });
    expect(state.scorecard.bowling[0].runsConceded).toBe(6); // wide(1)+nb(1)+batter(4), NOT byes/legByes
  });

  test('credits wicket to bowler on BOWLED/CAUGHT/LBW but NOT on RUN_OUT (even on illegal delivery)', () => {
    const deliveries = makeSeq([
      { wicket: { type: 'BOWLED', dismissedPlayerId: 's1', incomingBatterId: 's3' } },
      { isWide: true, wicket: { type: 'RUN_OUT', dismissedPlayerId: 's2', fielderId: 'f1', isDirectHit: true, incomingBatterId: 's1' } },
    ]);
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    expect(state.wickets).toBe(2);
    expect(state.legalBalls).toBe(1);
    expect(state.scorecard.bowling[0].wickets).toBe(1); // Only BOWLED credited
    expect(state.scorecard.fallOfWickets).toHaveLength(2);
  });

  test('detects maiden over, all-out, overs completed, target reached, and match result', () => {
    const maiden = makeSeq([
      { batterRuns: 0 }, { batterRuns: 0 }, { batterRuns: 0 },
      { batterRuns: 0 }, { batterRuns: 0 }, { batterRuns: 0 },
    ]);
    const maidenState = replayInningsState({ deliveries: maiden, oversLimit: 1, maxWickets: 10, playerMap: P });
    expect(maidenState.scorecard.bowling[0].maidens).toBe(1);
    expect(maidenState.isCompleted).toBe(true);
    expect(maidenState.completionReason).toBe('OVERS_COMPLETED');

    const allOut = replayInningsState({
      deliveries: makeSeq([{ wicket: { type: 'BOWLED', dismissedPlayerId: 's1' } }]),
      oversLimit: 5,
      maxWickets: 1,
      playerMap: P,
    });
    expect(allOut.isCompleted).toBe(true);
    expect(allOut.completionReason).toBe('ALL_OUT');

    const chase = replayInningsState({
      deliveries: makeSeq([{ batterRuns: 6 }, { batterRuns: 6 }]),
      oversLimit: 5,
      maxWickets: 10,
      targetRuns: 11,
      playerMap: P,
    });
    expect(chase.isCompleted).toBe(true);
    expect(chase.completionReason).toBe('TARGET_REACHED');

    const winByWkts = computeMatchResult({
      innings1: { battingTeamId: 't1', totalRuns: 10 },
      innings2: { battingTeamId: 't2', totalRuns: 12, wickets: 2, maxWickets: 10 },
      teamNames: { t1: 'Alpha', t2: 'Beta' },
    });
    expect(winByWkts).toMatchObject({ type: 'WIN_BY_WICKETS', winnerTeamId: 't2', margin: 8 });

    const tie = computeMatchResult({
      innings1: { battingTeamId: 't1', totalRuns: 10 },
      innings2: { battingTeamId: 't2', totalRuns: 10, wickets: 5, maxWickets: 10 },
      teamNames: { t1: 'Alpha', t2: 'Beta' },
    });
    expect(tie.type).toBe('TIE');
  });

  test('undoing a delivery recalculates totals cleanly', () => {
    const deliveries = makeSeq([{ batterRuns: 4 }, { batterRuns: 6 }]);
    deliveries[1].isUndone = true;
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    expect(state.totalRuns).toBe(4);
    expect(state.legalBalls).toBe(1);
    expect(state.scorecard.batting[0].sixes).toBe(0);
  });

  test('retired hurt does not add wicket/ball and allows the batter to return later', () => {
    const deliveries = [
      { _id: 'r1', sequenceNumber: 1, overNumber: 0, ballInOver: 1, strikerId: 's1', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 4, totalRuns: 4, isLegalDelivery: true, isBoundaryFour: true, extras: {} },
      { _id: 'r2', sequenceNumber: 2, overNumber: 0, ballInOver: 2, strikerId: 's1', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 0, totalRuns: 0, isLegalDelivery: false, extras: {}, retiredHurt: { batterPlayerId: 's1', incomingBatterId: 's3' } },
      { _id: 'r3', sequenceNumber: 3, overNumber: 0, ballInOver: 2, strikerId: 's3', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 0, totalRuns: 0, isLegalDelivery: true, extras: {}, wicket: { type: 'BOWLED', dismissedPlayerId: 's3', incomingBatterId: 's1', bowlerCreditedWicket: true } },
    ];
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    expect(state.wickets).toBe(1); // Only s3's bowled counts as a wicket
    expect(state.legalBalls).toBe(2); // Retired hurt did NOT consume a legal ball
    expect(state.strikerId).toBe('s1'); // s1 returned after s3 got out
    const s1 = state.scorecard.batting.find((b) => b.playerId === 's1');
    expect(s1.isOut).toBe(false);
    expect(s1.isRetiredHurt).toBe(false);
    expect(s1.dismissalText).toBe('not out');
    const s3 = state.scorecard.batting.find((b) => b.playerId === 's3');
    expect(s3.isOut).toBe(true);
  });

  test('never marks more than 2 batters as not out; any non-out batter off the crease is retired hurt', () => {
    // s1 & s2 start; s3 replaces s1 without a wicket or explicit retiredHurt flag (legacy edge case)
    const deliveries = [
      { _id: 'e1', sequenceNumber: 1, overNumber: 0, ballInOver: 1, strikerId: 's1', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 2, totalRuns: 2, isLegalDelivery: true, extras: {} },
      { _id: 'e2', sequenceNumber: 2, overNumber: 0, ballInOver: 2, strikerId: 's3', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 4, totalRuns: 4, isLegalDelivery: true, isBoundaryFour: true, extras: {} },
    ];
    const state = replayInningsState({ deliveries, oversLimit: 20, maxWickets: 10, playerMap: P });
    const notOutBatters = state.scorecard.batting.filter((b) => !b.isOut && !b.isRetiredHurt);
    expect(notOutBatters.length).toBeLessThanOrEqual(2);
    const s1 = state.scorecard.batting.find((b) => b.playerId === 's1');
    expect(s1.isRetiredHurt).toBe(true);
    expect(s1.dismissalText).toBe('retired hurt');
  });

  test('rotates strike accurately on partial bye/leg-bye/wide extras (no NaN bug)', () => {
    expect(shouldRotateStrike({ extras: { bye: 1 } })).toBe(true);
    expect(shouldRotateStrike({ extras: { bye: 2 } })).toBe(false);
    expect(shouldRotateStrike({ extras: { legBye: 1 } })).toBe(true);
    expect(shouldRotateStrike({ extras: { legBye: 3 } })).toBe(true);
    expect(shouldRotateStrike({ extras: { wide: 1 } })).toBe(false);
    expect(shouldRotateStrike({ extras: { wide: 2 } })).toBe(true);
    expect(shouldRotateStrike({ batterRuns: 1, extras: { noBall: 1 } })).toBe(true);

    // Full replay: bye(1) swaps s1 -> s2; legBye(1) swaps s2 -> s1; wide(2) swaps s1 -> s2
    const deliveries = [
      { _id: 'b1', sequenceNumber: 1, overNumber: 0, ballInOver: 1, strikerId: 's1', nonStrikerId: 's2', bowlerId: 'b1', batterRuns: 0, totalRuns: 1, isLegalDelivery: true, extras: { bye: 1 } },
    ];
    expect(replayInningsState({ deliveries, playerMap: P }).strikerId).toBe('s2');

    const deliveries2 = [
      ...deliveries,
      { _id: 'b2', sequenceNumber: 2, overNumber: 0, ballInOver: 2, strikerId: 's2', nonStrikerId: 's1', bowlerId: 'b1', batterRuns: 0, totalRuns: 1, isLegalDelivery: true, extras: { legBye: 1 } },
    ];
    expect(replayInningsState({ deliveries: deliveries2, playerMap: P }).strikerId).toBe('s1');
  });

  test('handles run-out with completed runs and explicit incoming batter end', () => {
    // 1 run completed, non-striker s2 run out going for 2nd -> s3 comes in at striker's end
    const d1 = makeSeq([
      { batterRuns: 1, wicket: { type: 'RUN_OUT', dismissedPlayerId: 's2', fielderId: 'f1', incomingBatterId: 's3' } },
    ]);
    const st1 = replayInningsState({ deliveries: d1, playerMap: P });
    expect(st1.totalRuns).toBe(1);
    expect(st1.wickets).toBe(1);
    expect(st1.strikerId).toBe('s3');
    expect(st1.nonStrikerId).toBe('s1');
    expect(st1.scorecard.recentDeliveries[0].badgeLabel).toBe('1+W');

    // 1 run completed, striker s1 run out going for 2nd -> s2 on strike, s3 at non-striker
    const d2 = makeSeq([
      { batterRuns: 1, wicket: { type: 'RUN_OUT', dismissedPlayerId: 's1', fielderId: 'f1', incomingBatterId: 's3' } },
    ]);
    const st2 = replayInningsState({ deliveries: d2, playerMap: P });
    expect(st2.strikerId).toBe('s2');
    expect(st2.nonStrikerId).toBe('s3');

    // Explicit override: batters crossed before run-out so new batter s3 takes strike
    const d3 = makeSeq([
      { batterRuns: 1, wicket: { type: 'RUN_OUT', dismissedPlayerId: 's1', fielderId: 'f1', incomingBatterId: 's3', incomingBatterOnStrike: true } },
    ]);
    const st3 = replayInningsState({ deliveries: d3, playerMap: P });
    expect(st3.strikerId).toBe('s3');
    expect(st3.nonStrikerId).toBe('s2');

    // MCC Law 18.11: CAUGHT puts new batter on strike mid-over (even if batters crossed / 0 runs)
    const d4 = makeSeq([
      { wicket: { type: 'CAUGHT', dismissedPlayerId: 's1', fielderId: 'f1', incomingBatterId: 's3' } },
    ]);
    const st4 = replayInningsState({ deliveries: d4, playerMap: P });
    expect(st4.strikerId).toBe('s3');
    expect(st4.nonStrikerId).toBe('s2');
  });

  test('handles overthrow runs accurately for totals, batter/bowler credit, boundary flags, and strike swap', () => {
    // 2 off bat + 1 overthrow = 3 total (batter +3, bowler +3, swaps strike, NOT a boundary)
    const d1 = makeSeq([{ batterRuns: 2, overthrowRuns: 1 }]);
    const st1 = replayInningsState({ deliveries: d1, playerMap: P });
    expect(st1.totalRuns).toBe(3);
    expect(st1.strikerId).toBe('s2');
    expect(st1.scorecard.batting.find((b) => b.playerId === 's1')).toMatchObject({ runs: 3, fours: 0, sixes: 0 });
    expect(st1.scorecard.bowling[0].runsConceded).toBe(3);
    expect(st1.scorecard.recentDeliveries[0].badgeLabel).toBe('3');

    // 2 off bat + 4 overthrow = 6 total (NOT marked as a six, even runs -> no strike swap)
    const d2 = makeSeq([{ batterRuns: 2, overthrowRuns: 4 }]);
    const st2 = replayInningsState({ deliveries: d2, playerMap: P });
    expect(st2.totalRuns).toBe(6);
    expect(st2.strikerId).toBe('s1');
    expect(st2.scorecard.batting.find((b) => b.playerId === 's1')).toMatchObject({ runs: 6, fours: 0, sixes: 0 });
  });
});
