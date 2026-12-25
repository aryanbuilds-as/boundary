import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import {
  User,
  PlayerProfile,
  Team,
  TeamPlayer,
  Tournament,
  TournamentMember,
  TournamentTeam,
  Match,
  ScoringAssignment,
  Innings,
} from '../models/index.js';
import { recordDeliveryEvent } from '../services/scoring/matchScoringService.js';
import { recalculateAndPersistMatchMvp } from '../services/statistics/mvpPersistenceService.js';
import { logger } from '../utils/logger.js';

/**
 * LOCAL DEVELOPMENT SEED SCRIPT ONLY.
 * Never run with demo passwords in production.
 */
async function seed() {
  if (env.isProd) {
    throw new Error('Refusing to run demo seed script in production.');
  }

  await connectDb(env.mongodbUri);

  const existing = await Tournament.findOne({ slug: 'metro-premier-t20-league-2026' });
  if (existing) {
    logger.info('Seed data already exists. Skipping duplicate seed.');
    await disconnectDb();
    return;
  }

  const demoPasswordHash = await bcrypt.hash('DemoPass123!', 10);

  const adminUser = await User.create({
    name: 'Vikram Nair',
    username: 'vikram_admin',
    email: 'admin.demo@boundary.local',
    passwordHash: demoPasswordHash,
    accountType: 'USER',
  });

  const scorerUser = await User.create({
    name: 'Priya Menon',
    username: 'priya_scorer',
    email: 'scorer.demo@boundary.local',
    passwordHash: demoPasswordHash,
    accountType: 'USER',
  });

  const playerUser = await User.create({
    name: 'Arjun Sharma',
    username: 'arjun_sharma',
    email: 'player.demo@boundary.local',
    passwordHash: demoPasswordHash,
    accountType: 'USER',
  });

  const tournament = await Tournament.create({
    name: 'Metro Premier T20 League 2026',
    slug: 'metro-premier-t20-league-2026',
    description: 'Premier city-wide T20 club championship played at Central Oval & City Grounds.',
    location: 'Central Oval, Mumbai',
    format: 'T20',
    oversPerInnings: 20,
    maxOversPerBowler: 4,
    playersPerTeam: 11,
    startDate: new Date('2026-12-01'),
    endDate: new Date('2026-12-30'),
    visibility: 'PUBLIC',
    status: 'LIVE',
    createdByUserId: adminUser._id,
  });

  await TournamentMember.create({
    tournamentId: tournament._id,
    userId: adminUser._id,
    role: 'TOURNAMENT_ADMIN',
    status: 'ACTIVE',
    addedByUserId: adminUser._id,
  });

  const teamDefs = [
    { name: 'Royal Strikers', shortName: 'RST', primaryColor: '#0F2544', city: 'Central' },
    { name: 'Harbour Titans', shortName: 'HTN', primaryColor: '#076C50', city: 'Harbour' },
    { name: 'Metro Kings', shortName: 'MKG', primaryColor: '#BE123C', city: 'Downtown' },
    { name: 'Valley Mavericks', shortName: 'VMV', primaryColor: '#B45309', city: 'Valley' },
  ];

  const teams = {};
  for (const td of teamDefs) {
    const t = await Team.create({ ...td, createdByUserId: adminUser._id });
    teams[td.shortName] = t;
    await TournamentTeam.create({
      tournamentId: tournament._id,
      teamId: t._id,
      addedByUserId: adminUser._id,
    });
  }

  async function makePlayer(fullName, phone, role, jersey, teamShort, linkUser = null) {
    const p = await PlayerProfile.create({
      fullName,
      phone,
      normalizedPhone: phone,
      playingRole: role,
      jerseyNumber: jersey,
      userId: linkUser?._id || null,
      profileStatus: linkUser ? 'CLAIMED' : 'UNCLAIMED',
      createdByUserId: adminUser._id,
      createdByTournamentId: tournament._id,
    });
    await TeamPlayer.create({
      teamId: teams[teamShort]._id,
      playerId: p._id,
      tournamentId: tournament._id,
      jerseyNumber: jersey,
      addedByUserId: adminUser._id,
    });
    return p;
  }

  const rstPlayers = [
    await makePlayer('Arjun Sharma', '+919876543201', 'BATTER', 18, 'RST', playerUser),
    await makePlayer('Rohan Verma', '+919876543202', 'ALL_ROUNDER', 7, 'RST'),
    await makePlayer('Dev Malhotra', '+919876543203', 'WICKETKEEPER', 11, 'RST'),
    await makePlayer('Kabir Joshi', '+919876543204', 'BOWLER', 93, 'RST'),
    await makePlayer('Siddharth Rao', '+919876543205', 'BOWLER', 24, 'RST'),
  ];

  const htnPlayers = [
    await makePlayer('Karan Patel', '+919876543301', 'BOWLER', 9, 'HTN'),
    await makePlayer('Neeraj Kulkarni', '+919876543302', 'BATTER', 45, 'HTN'),
    await makePlayer('Sameer Khan', '+919876543303', 'ALL_ROUNDER', 33, 'HTN'),
    await makePlayer('Varun Deshmukh', '+919876543304', 'WICKETKEEPER', 1, 'HTN'),
    await makePlayer('Aakash Iyer', '+919876543305', 'BOWLER', 15, 'HTN'),
  ];

  // Match 1: LIVE match (RST vs HTN) with real recorded deliveries
  const liveMatch = await Match.create({
    tournamentId: tournament._id,
    matchNumber: 1,
    title: 'Match 1 · Group A',
    teamAId: teams.RST._id,
    teamBId: teams.HTN._id,
    venue: 'Central Oval',
    scheduledAt: new Date(),
    format: 'T20',
    oversPerInnings: 20,
    maxOversPerBowler: 4,
    playersPerTeam: 5,
    status: 'LIVE',
    toss: { winnerTeamId: teams.HTN._id, decision: 'BAT' },
    playingXiTeamA: rstPlayers.map((p, i) => ({ playerId: p._id, isCaptain: i === 0, isWicketkeeper: i === 2 })),
    playingXiTeamB: htnPlayers.map((p, i) => ({ playerId: p._id, isCaptain: i === 1, isWicketkeeper: i === 3 })),
    createdByUserId: adminUser._id,
  });

  await ScoringAssignment.create({
    matchId: liveMatch._id,
    userId: scorerUser._id,
    status: 'ACTIVE',
    assignedByUserId: adminUser._id,
  });

  const inn1 = await Innings.create({
    matchId: liveMatch._id,
    inningsNumber: 1,
    battingTeamId: teams.HTN._id,
    bowlingTeamId: teams.RST._id,
    oversLimit: 20,
    maxWickets: 4,
    strikerId: htnPlayers[1]._id,
    nonStrikerId: htnPlayers[2]._id,
    bowlerId: rstPlayers[3]._id,
    status: 'IN_PROGRESS',
  });
  liveMatch.currentInningsNumber = 1;
  await liveMatch.save();

  const sampleBalls = [
    { batterRuns: 4 },
    { batterRuns: 1 },
    { batterRuns: 0 },
    { batterRuns: 6 },
    { batterRuns: 2 },
    { isWide: true, batterRuns: 0 },
    { batterRuns: 0, wicket: { type: 'CAUGHT', dismissedPlayerId: String(htnPlayers[2]._id), fielderId: String(rstPlayers[0]._id), incomingBatterId: String(htnPlayers[3]._id) } },
    { batterRuns: 4 },
    { batterRuns: 1 },
  ];

  for (let i = 0; i < sampleBalls.length; i += 1) {
    await recordDeliveryEvent({
      matchId: liveMatch._id,
      input: {
        ...sampleBalls[i],
        inningsId: String(inn1._id),
        clientEventId: `seed-m1-ball-${i + 1}`,
      },
      actorUserId: scorerUser._id,
    });
  }

  // Match 2: COMPLETED match (auto Man of the Match declared!)
  const compMatch = await Match.create({
    tournamentId: tournament._id,
    matchNumber: 2,
    title: 'Match 2 · Group A',
    teamAId: teams.RST._id,
    teamBId: teams.HTN._id,
    venue: 'City Grounds',
    scheduledAt: new Date(Date.now() - 86400000),
    format: 'T20',
    oversPerInnings: 2,
    maxOversPerBowler: 1,
    playersPerTeam: 5,
    status: 'SCHEDULED',
    toss: { winnerTeamId: teams.RST._id, decision: 'BOWL' },
    playingXiTeamA: rstPlayers.map((p, i) => ({ playerId: p._id, isCaptain: i === 0, isWicketkeeper: i === 2 })),
    playingXiTeamB: htnPlayers.map((p, i) => ({ playerId: p._id, isCaptain: i === 1, isWicketkeeper: i === 3 })),
    createdByUserId: adminUser._id,
  });

  const cInn1 = await Innings.create({
    matchId: compMatch._id,
    inningsNumber: 1,
    battingTeamId: teams.HTN._id,
    bowlingTeamId: teams.RST._id,
    oversLimit: 1,
    maxWickets: 4,
    strikerId: htnPlayers[1]._id,
    nonStrikerId: htnPlayers[2]._id,
    bowlerId: rstPlayers[3]._id,
    status: 'IN_PROGRESS',
  });
  compMatch.currentInningsNumber = 1;
  await compMatch.save();

  const c1Balls = [
    { batterRuns: 2 },
    { batterRuns: 4 },
    { batterRuns: 0, wicket: { type: 'BOWLED', dismissedPlayerId: String(htnPlayers[1]._id), incomingBatterId: String(htnPlayers[3]._id) } },
    { batterRuns: 1 },
    { batterRuns: 0 },
    { batterRuns: 2 },
  ];
  for (let i = 0; i < c1Balls.length; i += 1) {
    await recordDeliveryEvent({
      matchId: compMatch._id,
      input: { ...c1Balls[i], inningsId: String(cInn1._id), clientEventId: `seed-m2-i1-${i + 1}` },
      actorUserId: adminUser._id,
    });
  }

  const cInn2 = await Innings.create({
    matchId: compMatch._id,
    inningsNumber: 2,
    battingTeamId: teams.RST._id,
    bowlingTeamId: teams.HTN._id,
    oversLimit: 1,
    maxWickets: 4,
    targetRuns: 10,
    strikerId: rstPlayers[0]._id,
    nonStrikerId: rstPlayers[1]._id,
    bowlerId: htnPlayers[0]._id,
    status: 'IN_PROGRESS',
  });
  compMatch.currentInningsNumber = 2;
  await compMatch.save();

  const c2Balls = [
    { batterRuns: 4 },
    { batterRuns: 6 },
  ];
  for (let i = 0; i < c2Balls.length; i += 1) {
    await recordDeliveryEvent({
      matchId: compMatch._id,
      input: { ...c2Balls[i], inningsId: String(cInn2._id), clientEventId: `seed-m2-i2-${i + 1}` },
      actorUserId: adminUser._id,
    });
  }

  await recalculateAndPersistMatchMvp(compMatch._id, { actorUserId: adminUser._id });

  // Match 3: UPCOMING match
  await Match.create({
    tournamentId: tournament._id,
    matchNumber: 3,
    title: 'Match 3 · Group B',
    teamAId: teams.MKG._id,
    teamBId: teams.VMV._id,
    venue: 'Central Oval',
    scheduledAt: new Date(Date.now() + 86400000 * 2),
    format: 'T20',
    oversPerInnings: 20,
    maxOversPerBowler: 4,
    playersPerTeam: 11,
    status: 'SCHEDULED',
    createdByUserId: adminUser._id,
  });

  logger.info('Development seed completed!', {
    tournament: tournament.slug,
    demoAccounts: [
      'admin.demo@boundary.local / DemoPass123! (Tournament Admin)',
      'scorer.demo@boundary.local / DemoPass123! (Assigned Scorer for Match 1)',
      'player.demo@boundary.local / DemoPass123! (Linked Player: Arjun Sharma)',
    ],
  });

  await disconnectDb();
}

seed().catch(async (err) => {
  logger.error('Seed failed', { error: err.message });
  await disconnectDb();
  process.exit(1);
});
