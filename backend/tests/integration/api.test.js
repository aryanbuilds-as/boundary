import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';

let mongod;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
  app = createApp();
});

afterAll(async () => {
  await disconnectDb();
  if (mongod) await mongod.stop();
});

describe('Cricket Platform Full API Integration', () => {
  let adminToken;
  let scorerToken;
  let scorerId;
  let outsiderToken;
  let tournamentId;
  let teamAId;
  let teamBId;
  let pA1;
  let pA2;
  let pB1;
  let pB2;
  let matchId;
  let assignmentId;
  let inn1Id;

  test('rejects forgot-password and reset-password endpoints (not implemented)', async () => {
    const r1 = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'x@y.com' });
    const r2 = await request(app).post('/api/v1/auth/reset-password').send({ token: 'abc', password: 'Password123!' });
    expect(r1.status).toBe(404);
    expect(r2.status).toBe(404);
  });

  test('public registration always creates USER and rejects privilege escalation fields', async () => {
    const bad = await request(app).post('/api/v1/auth/register').send({
      name: 'Hacker',
      username: 'hacker1',
      email: 'hacker@example.com',
      password: 'Password123!',
      accountType: 'PLATFORM_ADMIN',
    });
    expect(bad.status).toBe(400);

    const adminReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Tournament Owner',
      username: 'owner_user',
      email: 'owner@example.com',
      password: 'Password123!',
    });
    expect(adminReg.status).toBe(201);
    expect(adminReg.body.data.user.accountType).toBe('USER');
    adminToken = adminReg.body.data.accessToken;

    const scorerReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Match Scorer',
      username: 'scorer_user',
      email: 'scorer@example.com',
      password: 'Password123!',
    });
    expect(scorerReg.status).toBe(201);
    scorerToken = scorerReg.body.data.accessToken;
    scorerId = scorerReg.body.data.user._id;

    const outsiderReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Outsider User',
      username: 'outsider_user',
      email: 'outsider@example.com',
      password: 'Password123!',
    });
    outsiderToken = outsiderReg.body.data.accessToken;
  });

  test('creator creates tournament and becomes tournament-scoped admin only', async () => {
    const res = await request(app)
      .post('/api/v1/tournaments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Integration Test Cup',
        format: 'T20',
        oversPerInnings: 1,
        playersPerTeam: 3,
        startDate: '2026-12-25',
        endDate: '2026-12-31',
      });
    expect(res.status).toBe(201);
    tournamentId = res.body.data.tournament._id;

    // Outsider cannot edit owner's tournament
    const forbid = await request(app)
      .patch(`/api/v1/tournaments/${tournamentId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ name: 'Hijacked' });
    expect(forbid.status).toBe(403);
  });

  test('creates teams and unlinked player profiles with required normalized phone; hides phone publicly', async () => {
    const tA = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/teams`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Royal Strikers', shortName: 'RST' });
    const tB = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/teams`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Harbour Titans', shortName: 'HTN' });
    teamAId = tA.body.data.team._id;
    teamBId = tB.body.data.team._id;

    // Phone required
    const missingPhone = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/players`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'No Phone Player', teamId: teamAId });
    expect(missingPhone.status).toBe(400);

    const mk = async (fullName, phone, teamId) => {
      const r = await request(app)
        .post(`/api/v1/tournaments/${tournamentId}/players`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ fullName, phone, teamId });
      expect(r.status).toBe(201);
      expect(r.body.data.player.userId).toBeNull();
      expect(r.body.data.player.profileStatus).toBe('UNCLAIMED');
      expect(r.body.data.player.normalizedPhone).toMatch(/^\+91/);
      return r.body.data.player._id;
    };

    pA1 = await mk('Arjun Sharma', '98765 43210', teamAId);
    pA2 = await mk('Rohan Verma', '+91-9876543211', teamAId);
    pB1 = await mk('Karan Patel', '9876543220', teamBId);
    pB2 = await mk('Neeraj Kulkarni', '9876543221', teamBId);

    // Public read MUST NOT expose phone/normalizedPhone/email
    const pub = await request(app).get(`/api/v1/players/${pA1}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.player.phone).toBeUndefined();
    expect(pub.body.data.player.normalizedPhone).toBeUndefined();
    expect(pub.body.data.player.email).toBeUndefined();
  });

  test('schedules match, assigns scorer, enforces permissions, scores with idempotency, auto-declares MOTM, and audits override', async () => {
    const mRes = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/matches`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        teamAId,
        teamBId,
        venue: 'Central Oval',
        scheduledAt: new Date().toISOString(),
        oversPerInnings: 1,
        playersPerTeam: 3,
      });
    expect(mRes.status).toBe(201);
    matchId = mRes.body.data.match._id;

    // Set Playing XI
    await request(app)
      .patch(`/api/v1/matches/${matchId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playingXiTeamA: [{ playerId: pA1, isCaptain: true }, { playerId: pA2 }],
        playingXiTeamB: [{ playerId: pB1, isCaptain: true }, { playerId: pB2 }],
      });

    // Assign scorer
    const assign = await request(app)
      .post(`/api/v1/matches/${matchId}/scorer-assignments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: scorerId });
    expect(assign.status).toBe(201);
    assignmentId = assign.body.data.assignment._id;

    // Start innings 1 as assigned scorer
    const start1 = await request(app)
      .post(`/api/v1/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({
        inningsNumber: 1,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        strikerId: pA1,
        nonStrikerId: pA2,
        bowlerId: pB1,
        oversLimit: 1,
      });
    expect(start1.status).toBe(201);
    inn1Id = start1.body.data.innings._id;

    // Outsider cannot score
    const unauthScore = await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ clientEventId: 'evil-1', inningsId: inn1Id, batterRuns: 6 });
    expect(unauthScore.status).toBe(403);

    // Scorer records 6 deliveries (first with idempotency check)
    const d1 = await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ clientEventId: 'evt-1', inningsId: inn1Id, batterRuns: 4 });
    expect(d1.status).toBe(201);

    const dup = await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ clientEventId: 'evt-1', inningsId: inn1Id, batterRuns: 4 });
    expect(dup.status).toBe(200);
    expect(dup.body.data.duplicate).toBe(true);

    // Regression test: undo last ball and immediately record a replacement ball (must NOT hit inningsId duplicate error)
    const d1Id = d1.body.data.delivery._id;
    const undoRes = await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries/${d1Id}/undo`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ reason: 'Wrong runs entered' });
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.data.state.totalRuns).toBe(0);

    const replacement = await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ clientEventId: 'evt-1-replacement', inningsId: inn1Id, batterRuns: 4 });
    expect(replacement.status).toBe(201);
    expect(replacement.body.data.state.totalRuns).toBe(4);
    expect(replacement.body.data.state.legalBalls).toBe(1);

    // MVP / Man of the Match MUST NOT be calculated while the match is still LIVE
    const liveMvp = await request(app).get(`/api/v1/matches/${matchId}/mvp-leaderboard`);
    expect(liveMvp.status).toBe(200);
    expect(liveMvp.body.data.status).toBe('PENDING_COMPLETION');
    expect(liveMvp.body.data.topThree).toEqual([]);

    for (let i = 2; i <= 6; i += 1) {
      const r = await request(app)
        .post(`/api/v1/matches/${matchId}/deliveries`)
        .set('Authorization', `Bearer ${scorerToken}`)
        .send({ clientEventId: `evt-${i}`, inningsId: inn1Id, batterRuns: 1 });
      expect(r.status).toBe(201);
    }

    // Revoke scorer and verify blocked
    await request(app)
      .delete(`/api/v1/matches/${matchId}/scorer-assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const blockedStart = await request(app)
      .post(`/api/v1/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ inningsNumber: 2, battingTeamId: teamBId, bowlingTeamId: teamAId, strikerId: pB1, nonStrikerId: pB2, bowlerId: pA1 });
    expect(blockedStart.status).toBe(403);

    // Regression test: same team cannot bat in BOTH innings 1 and innings 2
    const sameTeamInn2 = await request(app)
      .post(`/api/v1/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 2, battingTeamId: teamAId, bowlingTeamId: teamBId, strikerId: pA1, nonStrikerId: pA2, bowlerId: pB1, oversLimit: 1 });
    expect(sameTeamInn2.status).toBe(400);

    // Tournament admin can finish innings 2 and trigger AUTOMATIC Man of the Match declaration!
    const start2 = await request(app)
      .post(`/api/v1/matches/${matchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 2, battingTeamId: teamBId, bowlingTeamId: teamAId, strikerId: pB1, nonStrikerId: pB2, bowlerId: pA1, oversLimit: 1 });
    const inn2Id = start2.body.data.innings._id;

    // Chase target 10 in 2 balls (4 + 6)
    await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'evt-i2-1', inningsId: inn2Id, batterRuns: 4 });
    await request(app)
      .post(`/api/v1/matches/${matchId}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'evt-i2-2', inningsId: inn2Id, batterRuns: 6 });

    // Verify public Man of the Match is AUTOMATICALLY declared (no admin approval needed!)
    const motm = await request(app).get(`/api/v1/matches/${matchId}/man-of-the-match`);
    expect(motm.status).toBe(200);
    expect(motm.body.data.matchStatus).toBe('COMPLETED');
    expect(motm.body.data.award.awardStatus).toBe('DECLARED');
    expect(motm.body.data.award.descriptor).toBe('System-Generated Award');
    const systemWinnerId = motm.body.data.award.winnerId;

    // Outsider cannot override or read private history
    const badOv = await request(app)
      .put(`/api/v1/matches/${matchId}/man-of-the-match`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ playerId: pA2, reason: 'Unauthorized attempt', confirmed: true });
    expect(badOv.status).toBe(403);
    const badHist = await request(app)
      .get(`/api/v1/matches/${matchId}/man-of-the-match/history`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(badHist.status).toBe(403);

    // Admin overrides Man of the Match with required reason & confirmation
    const ov = await request(app)
      .put(`/api/v1/matches/${matchId}/man-of-the-match`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ playerId: pA2, reason: 'Key partnership under match pressure.', confirmed: true });
    expect(ov.status).toBe(200);

    // Public view shows NEW official winner, NO private reason/audit!
    const pubAfter = await request(app).get(`/api/v1/matches/${matchId}/man-of-the-match`);
    expect(pubAfter.body.data.award.winnerId).toBe(pA2);
    expect(pubAfter.body.data.award.reason).toBeUndefined();
    expect(pubAfter.body.data.award.overriddenByUserId).toBeUndefined();

    // Admin history preserves ORIGINAL system winner + override event!
    const hist = await request(app)
      .get(`/api/v1/matches/${matchId}/man-of-the-match/history`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hist.status).toBe(200);
    expect(String(hist.body.data.award.systemGeneratedWinnerId._id)).toBe(systemWinnerId);
    expect(hist.body.data.history.length).toBeGreaterThanOrEqual(2);
    expect(hist.body.data.history.some((h) => h.action === 'SYSTEM_DECLARED')).toBe(true);
    expect(hist.body.data.history.some((h) => h.action === 'ADMIN_OVERRIDE')).toBe(true);
  });

  test('allows safe deletion of unused teams/players and protects teams/players used in matches', async () => {
    // Cannot delete team or player already used in matchId
    const blockedTeam = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/teams/${teamAId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedTeam.status).toBe(409);

    const blockedPlayer = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/players/${pA1}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedPlayer.status).toBe(409);

    // Create unused team & player
    const tempTeamRes = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/teams`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Temp Squad', shortName: 'TMP' });
    const tempTeamId = tempTeamRes.body.data.team._id;

    const tempPlayerRes = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/players`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Temp Player', phone: '9876543999', teamId: tempTeamId });
    const tempPlayerId = tempPlayerRes.body.data.player._id;

    // Outsider cannot delete
    const unauth = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/players/${tempPlayerId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(unauth.status).toBe(403);

    // Admin can remove player from team (keeping profile visible as unassigned), then reassign
    const rmFromTeam = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/teams/${tempTeamId}/players/${tempPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rmFromTeam.status).toBe(200);

    const listAfterRm = await request(app)
      .get(`/api/v1/tournaments/${tournamentId}/players`)
      .set('Authorization', `Bearer ${adminToken}`);
    const unassignedFound = listAfterRm.body.data.players.find((p) => String(p._id) === String(tempPlayerId));
    expect(unassignedFound).toBeDefined();
    expect(unassignedFound.team).toBeNull();

    const reassign = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/teams/${tempTeamId}/players`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ playerId: tempPlayerId });
    expect(reassign.status).toBe(201);

    // Admin can delete unused player and unused team
    const delPlayer = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/players/${tempPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delPlayer.status).toBe(200);

    const delTeam = await request(app)
      .delete(`/api/v1/tournaments/${tournamentId}/teams/${tempTeamId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delTeam.status).toBe(200);
  });

  test('locks batters during innings, prevents OUT batters returning, and allows retired hurt to return', async () => {
    const pA3Res = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/players`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Reserve Batter', phone: '9876543988', teamId: teamAId });
    const pA3 = pA3Res.body.data.player._id;

    const m2Res = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/matches`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ teamAId, teamBId, venue: 'Oval', scheduledAt: new Date().toISOString(), oversPerInnings: 2, playersPerTeam: 4 });
    const m2Id = m2Res.body.data.match._id;

    await request(app)
      .patch(`/api/v1/matches/${m2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playingXiTeamA: [{ playerId: pA1 }, { playerId: pA2 }, { playerId: pA3 }],
        playingXiTeamB: [{ playerId: pB1 }, { playerId: pB2 }],
      });

    const innRes = await request(app)
      .post(`/api/v1/matches/${m2Id}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 1, battingTeamId: teamAId, bowlingTeamId: teamBId, strikerId: pA1, nonStrikerId: pA2, bowlerId: pB1, oversLimit: 2 });
    const m2InnId = innRes.body.data.innings._id;

    // Arbitrary mid-innings batter swap must be rejected
    const hijack = await request(app)
      .post(`/api/v1/matches/${m2Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'lock-hijack', inningsId: m2InnId, strikerId: pA3, nonStrikerId: pA2, bowlerId: pB1, batterRuns: 1 });
    expect(hijack.status).toBe(400);

    // pA1 retires hurt -> pA3 replaces without adding wicket or ball
    const rh = await request(app)
      .post(`/api/v1/matches/${m2Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'lock-rh', inningsId: m2InnId, retiredHurt: { batterPlayerId: pA1, incomingBatterId: pA3, reason: 'Cramps' } });
    expect(rh.status).toBe(201);
    expect(rh.body.data.state.wickets).toBe(0);
    expect(rh.body.data.state.legalBalls).toBe(0);
    expect(String(rh.body.data.state.strikerId)).toBe(String(pA3));

    // pA3 gets OUT -> pA1 (retired hurt) returns cleanly!
    const wkt = await request(app)
      .post(`/api/v1/matches/${m2Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'lock-wkt', inningsId: m2InnId, wicket: { type: 'BOWLED', dismissedPlayerId: pA3, incomingBatterId: pA1 } });
    expect(wkt.status).toBe(201);
    expect(wkt.body.data.state.wickets).toBe(1);
    expect(String(wkt.body.data.state.strikerId)).toBe(String(pA1));

    // Trying to bring OUT batter pA3 back via retired hurt must be rejected
    const illegalReturn = await request(app)
      .post(`/api/v1/matches/${m2Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'lock-bad-ret', inningsId: m2InnId, retiredHurt: { batterPlayerId: pA1, incomingBatterId: pA3 } });
    expect(illegalReturn.status).toBe(400);
  });

  test('blocks returning to Innings 1 when Innings 2 has deliveries, and allows it once all Innings 2 balls are undone', async () => {
    const m3Res = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/matches`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ teamAId, teamBId, venue: 'Ground 3', scheduledAt: new Date().toISOString(), oversPerInnings: 1, playersPerTeam: 3 });
    const m3Id = m3Res.body.data.match._id;

    await request(app)
      .patch(`/api/v1/matches/${m3Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playingXiTeamA: [{ playerId: pA1 }, { playerId: pA2 }],
        playingXiTeamB: [{ playerId: pB1 }, { playerId: pB2 }],
      });

    // Complete Innings 1 (6 balls)
    const i1Res = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 1, battingTeamId: teamAId, bowlingTeamId: teamBId, strikerId: pA1, nonStrikerId: pA2, bowlerId: pB1, oversLimit: 1 });
    const i1Id = i1Res.body.data.innings._id;
    let lastInn1BallId;
    for (let i = 1; i <= 6; i += 1) {
      const r = await request(app)
        .post(`/api/v1/matches/${m3Id}/deliveries`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ clientEventId: `m3-i1-${i}`, inningsId: i1Id, batterRuns: 2 });
      lastInn1BallId = r.body.data.delivery._id;
    }

    // Start Innings 2 (0 balls so far) -> CAN go back to Innings 1
    const i2Res = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 2, battingTeamId: teamBId, bowlingTeamId: teamAId, strikerId: pB1, nonStrikerId: pB2, bowlerId: pA1, oversLimit: 1 });
    const i2Id = i2Res.body.data.innings._id;

    const backBeforeBalls = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings/reopen-previous`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(backBeforeBalls.status).toBe(200);
    expect(backBeforeBalls.body.data.innings.inningsNumber).toBe(1);

    // Re-start Innings 2 and record 1 ball -> CANNOT go back OR undo Innings 1 ball
    const i2Again = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ inningsNumber: 2, battingTeamId: teamBId, bowlingTeamId: teamAId, strikerId: pB1, nonStrikerId: pB2, bowlerId: pA1, oversLimit: 1 });
    const i2AgainId = i2Again.body.data.innings._id;

    const i2Ball1 = await request(app)
      .post(`/api/v1/matches/${m3Id}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'm3-i2-1', inningsId: i2AgainId, batterRuns: 1 });
    expect(i2Ball1.status).toBe(201);

    const blockedBack = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings/reopen-previous`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blockedBack.status).toBe(400);

    const blockedUndoInn1 = await request(app)
      .post(`/api/v1/matches/${m3Id}/deliveries/${lastInn1BallId}/undo`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Try editing locked Inn 1' });
    expect(blockedUndoInn1.status).toBe(400);

    // Undo that 1 ball in Innings 2 -> back to 0 active balls -> CAN go back to Innings 1 again!
    await request(app)
      .post(`/api/v1/matches/${m3Id}/deliveries/${i2Ball1.body.data.delivery._id}/undo`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Clear Innings 2' });

    const backAfterUndo = await request(app)
      .post(`/api/v1/matches/${m3Id}/innings/reopen-previous`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(backAfterUndo.status).toBe(200);
    expect(backAfterUndo.body.data.innings.status).toBe('IN_PROGRESS');
  });

  test('serves tournament NRR, team detail, manual calculator, and prediction endpoints without mutating official standings', async () => {
    const beforePt = await request(app).get(`/api/v1/tournaments/${tournamentId}/points-table`);
    expect(beforePt.status).toBe(200);
    expect(beforePt.body.data.tieBreakRules).toBeDefined();

    const nrrRes = await request(app).get(`/api/v1/tournaments/${tournamentId}/net-run-rate`);
    expect(nrrRes.status).toBe(200);
    expect(nrrRes.body.data.teams.length).toBeGreaterThanOrEqual(2);

    const teamDetail = await request(app).get(`/api/v1/tournaments/${tournamentId}/teams/${teamAId}`);
    expect(teamDetail.status).toBe(200);
    expect(teamDetail.body.data.standing).toBeDefined();

    const manual = await request(app)
      .post('/api/v1/net-run-rate/calculate')
      .send({
        tournamentId,
        teamId: teamAId,
        opponentTeamId: teamBId,
        quotaOvers: 1,
        teamRunsScored: 20,
        teamBallsFaced: 6,
        opponentRunsScored: 10,
        opponentBallsFaced: 6,
      });
    expect(manual.status).toBe(200);
    expect(manual.body.data.isSimulation).toBe(true);
    expect(manual.body.data.simulation.projectedTable.length).toBeGreaterThanOrEqual(2);

    const chase = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/nrr-prediction/chase`)
      .send({ teamId: teamAId, targetRuns: 15, oversQuota: 1, goalType: 'IMPROVE_NRR' });
    expect(chase.status).toBe(200);
    expect(chase.body.data.prediction.isSimulation).toBe(true);

    const batFirst = await request(app)
      .post(`/api/v1/tournaments/${tournamentId}/nrr-prediction/batting-first`)
      .send({ teamId: teamAId, firstInningsScore: 18, oversQuota: 1, goalType: 'IMPROVE_NRR' });
    expect(batFirst.status).toBe(200);
    expect(batFirst.body.data.prediction.mode).toBe('BATTING_FIRST');

    // Official standings MUST remain completely unchanged after simulations
    const afterPt = await request(app).get(`/api/v1/tournaments/${tournamentId}/points-table`);
    expect(afterPt.body.data.pointsTable).toEqual(beforePt.body.data.pointsTable);
  });

  test('creates standalone quick match without a tournament, adds name-only players, completes profile later, and scores/declares MOTM', async () => {
    const qRes = await request(app)
      .post('/api/v1/matches/quick')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        teamAName: 'Gully Strikers',
        teamAPlayers: ['Aryan', 'Rohit'],
        teamBName: 'Park Royals',
        teamBPlayers: ['Vikram', 'Karan'],
        oversPerInnings: 1,
        playersPerTeam: 3,
      });
    expect(qRes.status).toBe(201);
    const qMatchId = qRes.body.data.match._id;
    expect(qRes.body.data.match.isStandalone).toBe(true);
    expect(qRes.body.data.match.tournamentId).toBeNull();
    expect(qRes.body.data.playersA).toHaveLength(2);
    expect(qRes.body.data.playersA[0].isProfileComplete).toBe(false);
    expect(qRes.body.data.playersA[0].phone).toBeNull();

    const teamAQuickId = qRes.body.data.teamA._id;
    const teamBQuickId = qRes.body.data.teamB._id;
    const aryanId = qRes.body.data.playersA[0]._id;
    const rohitId = qRes.body.data.playersA[1]._id;
    const vikramId = qRes.body.data.playersB[0]._id;
    const karanId = qRes.body.data.playersB[1]._id;

    // Outsider cannot add players or score on creator's standalone match
    const forbidPlayer = await request(app)
      .post(`/api/v1/matches/${qMatchId}/players`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ fullName: 'Sneaky', teamId: teamAQuickId });
    expect(forbidPlayer.status).toBe(403);

    // Creator can add another name-only player without phone on standalone match
    const extraPlayer = await request(app)
      .post(`/api/v1/matches/${qMatchId}/players`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Sumit', teamId: teamAQuickId });
    expect(extraPlayer.status).toBe(201);
    expect(extraPlayer.body.data.player.isProfileComplete).toBe(false);

    // Standalone match appears in creator's mine=true listing and public listing
    const mineList = await request(app)
      .get('/api/v1/matches?mine=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mineList.body.data.matches.some((m) => String(m._id) === String(qMatchId))).toBe(true);

    // Start innings & record 1 ball for Aryan before completing his profile
    const i1 = await request(app)
      .post(`/api/v1/matches/${qMatchId}/innings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inningsNumber: 1,
        battingTeamId: teamAQuickId,
        bowlingTeamId: teamBQuickId,
        strikerId: aryanId,
        nonStrikerId: rohitId,
        bowlerId: vikramId,
        oversLimit: 1,
      });
    expect(i1.status).toBe(201);
    const qInn1Id = i1.body.data.innings._id;

    const ball = await request(app)
      .post(`/api/v1/matches/${qMatchId}/deliveries`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientEventId: 'quick-b1', inningsId: qInn1Id, batterRuns: 6 });
    expect(ball.status).toBe(201);
    expect(ball.body.data.state.totalRuns).toBe(6);

    // Complete Aryan's profile later — same _id preserved!
    const comp = await request(app)
      .patch(`/api/v1/matches/${qMatchId}/players/${aryanId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ phone: '9876543001', playingRole: 'ALL_ROUNDER', jerseyNumber: 7 });
    expect(comp.status).toBe(200);
    expect(comp.body.data.player._id).toBe(aryanId);
    expect(comp.body.data.player.isProfileComplete).toBe(true);
    expect(comp.body.data.player.normalizedPhone).toMatch(/^\+91/);

    // Public profile still hides phone and preserves Aryan's recorded stats
    const pubAryan = await request(app).get(`/api/v1/players/${aryanId}`);
    expect(pubAryan.status).toBe(200);
    expect(pubAryan.body.data.player.phone).toBeUndefined();
    expect(pubAryan.body.data.player.normalizedPhone).toBeUndefined();
    expect(pubAryan.body.data.stats?.runs).toBe(6);

    // Match live view works seamlessly for standalone match
    const liveView = await request(app).get(`/api/v1/matches/${qMatchId}/live`);
    expect(liveView.status).toBe(200);
    expect(liveView.body.data.match.tournamentId).toBeNull();
    expect(liveView.body.data.players[aryanId].fullName).toBe('Aryan');
  });
});
