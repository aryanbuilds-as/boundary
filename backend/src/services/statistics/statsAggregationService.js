import { Match, Innings, Delivery, Team, PlayerProfile, TournamentTeam } from '../../models/index.js';
import { computePointsTable } from './pointsTableService.js';
import { calculateEconomy, calculateStrikeRate, ballsToOversString } from '../../utils/overs.js';

export async function getTournamentPointsTable(tournament) {
  const [tournamentTeams, matches] = await Promise.all([
    TournamentTeam.find({ tournamentId: tournament._id, status: 'ACTIVE' }).lean(),
    Match.find({ tournamentId: tournament._id }).lean(),
  ]);

  const teamIds = tournamentTeams.map((tt) => tt.teamId);
  const teams = await Team.find({ _id: { $in: teamIds } }).select('name shortName logoUrl primaryColor').lean();

  const matchIds = matches.map((m) => m._id);
  const allInnings = await Innings.find({ matchId: { $in: matchIds } }).lean();
  const inningsByMatch = new Map();
  for (const inn of allInnings) {
    const key = String(inn.matchId);
    if (!inningsByMatch.has(key)) inningsByMatch.set(key, []);
    inningsByMatch.get(key).push(inn);
  }

  return computePointsTable({
    teams,
    matches,
    inningsByMatch,
    pointsSystem: tournament.pointsSystem,
    tieBreakRules: tournament.tieBreakRules,
  });
}

/**
 * Aggregates batting, bowling, and fielding stats directly from accepted Delivery documents.
 * Zero fabricated statistics.
 */
export async function aggregatePlayerStats({ matchIds = null, playerId = null } = {}) {
  const matchFilter = matchIds ? { _id: { $in: matchIds } } : {};
  const matches = await Match.find(matchFilter).select('_id tournamentId teamAId teamBId status scheduledAt venue').lean();
  const mIds = matches.map((m) => m._id);
  if (mIds.length === 0) return [];

  const [innings, deliveries] = await Promise.all([
    Innings.find({ matchId: { $in: mIds } }).select('_id matchId battingTeamId bowlingTeamId').lean(),
    Delivery.find({ matchId: { $in: mIds }, isUndone: false }).sort({ sequenceNumber: 1 }).lean(),
  ]);

  const innMap = new Map(innings.map((i) => [String(i._id), i]));
  const stats = new Map();

  function ensure(pid, teamId = null) {
    const id = String(pid);
    if (!stats.has(id)) {
      stats.set(id, {
        playerId: id,
        teamId: teamId ? String(teamId) : null,
        matches: new Set(),
        inningsBatted: new Set(),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dismissals: 0,
        highestScore: 0,
        matchRuns: new Map(),
        wickets: 0,
        bowlingBalls: 0,
        runsConceded: 0,
        dots: 0,
        maidens: 0,
        bestWickets: 0,
        bestRuns: 9999,
        matchBowling: new Map(),
        catches: 0,
        stumpings: 0,
        runOuts: 0,
        _overRuns: new Map(),
      });
    }
    return stats.get(id);
  }

  for (const d of deliveries) {
    const inn = innMap.get(String(d.inningsId));
    const batTeamId = inn?.battingTeamId ? String(inn.battingTeamId) : null;
    const bowlTeamId = inn?.bowlingTeamId ? String(inn.bowlingTeamId) : null;
    const mKey = String(d.matchId);

    const ex = d.extras || {};
    const exWide = Number(ex.wide || 0);
    const exNoBall = Number(ex.noBall || 0);
    const exBye = Number(ex.bye || 0);
    const exLegBye = Number(ex.legBye || 0);
    const batRuns = Number(d.batterRuns || 0);
    const overthrows = Number(d.overthrowRuns || 0);

    // Striker
    const s = ensure(d.strikerId, batTeamId);
    s.matches.add(mKey);
    s.inningsBatted.add(String(d.inningsId));
    if (exWide === 0) {
      s.balls += 1;
      const scored = batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0);
      s.runs += scored;
      s.matchRuns.set(mKey, (s.matchRuns.get(mKey) || 0) + scored);
      if (d.isBoundaryFour) s.fours += 1;
      if (d.isBoundarySix) s.sixes += 1;
    }

    // Non-striker participates in match
    const ns = ensure(d.nonStrikerId, batTeamId);
    ns.matches.add(mKey);

    // Bowler
    const bw = ensure(d.bowlerId, bowlTeamId);
    bw.matches.add(mKey);
    const bRuns = batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0) + exWide + exNoBall;
    bw.runsConceded += bRuns;
    const mbKey = mKey;
    const mb = bw.matchBowling.get(mbKey) || { wickets: 0, runs: 0 };
    mb.runs += bRuns;
    bw.matchBowling.set(mbKey, mb);

    const overKey = `${d.inningsId}:${d.overNumber}`;
    const ov = bw._overRuns.get(overKey) || { legalBalls: 0, runs: 0 };
    ov.runs += bRuns;
    if (d.isLegalDelivery) {
      bw.bowlingBalls += 1;
      ov.legalBalls += 1;
      if (bRuns === 0) bw.dots += 1;
    }
    bw._overRuns.set(overKey, ov);

    if (d.wicket?.type) {
      const dismissed = ensure(d.wicket.dismissedPlayerId, batTeamId);
      dismissed.dismissals += 1;
      if (d.wicket.bowlerCreditedWicket) {
        bw.wickets += 1;
        mb.wickets += 1;
      }
      if (d.wicket.type === 'CAUGHT' && d.wicket.fielderId) {
        const f = ensure(d.wicket.fielderId, bowlTeamId);
        f.matches.add(mKey);
        f.catches += 1;
      } else if (d.wicket.type === 'STUMPED' && d.wicket.fielderId) {
        const f = ensure(d.wicket.fielderId, bowlTeamId);
        f.matches.add(mKey);
        f.stumpings += 1;
      } else if (d.wicket.type === 'RUN_OUT' && d.wicket.fielderId) {
        const f = ensure(d.wicket.fielderId, bowlTeamId);
        f.matches.add(mKey);
        f.runOuts += 1;
      }
    }
  }

  let targetIds = [...stats.keys()];
  if (playerId) targetIds = targetIds.filter((id) => id === String(playerId));
  if (targetIds.length === 0) return [];

  const profiles = await PlayerProfile.find({ _id: { $in: targetIds } })
    .select('fullName photoUrl playingRole jerseyNumber')
    .lean();
  const profileMap = new Map(profiles.map((p) => [String(p._id), p]));

  const teamIds = [...new Set(targetIds.map((id) => stats.get(id).teamId).filter(Boolean))];
  const teams = await Team.find({ _id: { $in: teamIds } }).select('name shortName').lean();
  const teamMap = new Map(teams.map((t) => [String(t._id), t]));

  return targetIds.map((id) => {
    const st = stats.get(id);
    const prof = profileMap.get(id);
    const team = st.teamId ? teamMap.get(st.teamId) : null;

    let highestScore = 0;
    for (const r of st.matchRuns.values()) {
      if (r > highestScore) highestScore = r;
    }

    let maidens = 0;
    for (const ov of st._overRuns.values()) {
      if (ov.legalBalls === 6 && ov.runs === 0) maidens += 1;
    }

    let bestWickets = 0;
    let bestRuns = 0;
    for (const mb of st.matchBowling.values()) {
      if (mb.wickets > bestWickets || (mb.wickets === bestWickets && mb.runs < bestRuns && mb.wickets > 0)) {
        bestWickets = mb.wickets;
        bestRuns = mb.runs;
      }
    }

    return {
      playerId: id,
      fullName: prof?.fullName || 'Unknown Player',
      photoUrl: prof?.photoUrl || null,
      playingRole: prof?.playingRole || null,
      teamId: st.teamId,
      teamName: team?.name || '',
      teamShortName: team?.shortName || '',
      matchesPlayed: st.matches.size,
      inningsBatted: st.inningsBatted.size,
      runs: st.runs,
      balls: st.balls,
      fours: st.fours,
      sixes: st.sixes,
      highestScore,
      battingAverage: st.dismissals > 0 ? Number((st.runs / st.dismissals).toFixed(2)) : st.runs,
      strikeRate: calculateStrikeRate(st.runs, st.balls),
      wickets: st.wickets,
      bowlingBalls: st.bowlingBalls,
      oversBowled: ballsToOversString(st.bowlingBalls),
      runsConceded: st.runsConceded,
      maidens,
      dots: st.dots,
      bowlingAverage: st.wickets > 0 ? Number((st.runsConceded / st.wickets).toFixed(2)) : null,
      economy: calculateEconomy(st.runsConceded, st.bowlingBalls),
      bestBowling: bestWickets > 0 ? `${bestWickets}/${bestRuns}` : '-',
      catches: st.catches,
      stumpings: st.stumpings,
      runOuts: st.runOuts,
      totalFieldingDismissals: st.catches + st.stumpings + st.runOuts,
    };
  });
}
