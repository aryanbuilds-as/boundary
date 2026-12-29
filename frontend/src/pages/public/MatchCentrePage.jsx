import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Share2, Check, ClipboardList, Award, MessageSquare } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { getSocket } from '../../services/socket.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { DeliveryStrip } from '../../components/match/DeliveryStrip.jsx';
import { ManOfTheMatchPanel } from '../../components/match/ManOfTheMatchPanel.jsx';
import { ScorecardTable } from '../../components/match/ScorecardTable.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function MatchCentrePage() {
  const { matchId } = useParams();
  const [tab, setTab] = useState('summary');
  const [live, setLive] = useState(null);
  const [commentary, setCommentary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [socketDisconnected, setSocketDisconnected] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      const [lRes, cRes] = await Promise.all([
        api.get(`/matches/${matchId}/live`),
        api.get(`/matches/${matchId}/commentary`),
      ]);
      setLive(lRes.data.data);
      setCommentary(cRes.data.data.commentary || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadSnapshot();
    const socket = getSocket();
    let hadDisconnect = false;
    socket.emit('join:match', matchId);

    const onDisconnect = () => {
      hadDisconnect = true;
      setSocketDisconnected(true);
    };
    const onConnect = () => {
      setSocketDisconnected(false);
      socket.emit('join:match', matchId);
      // Only refetch authoritative snapshot from REST when recovering from a disconnect
      if (hadDisconnect) {
        hadDisconnect = false;
        loadSnapshot();
      }
    };

    // Direct WebSocket state patching — zero extra REST/MongoDB reads per ball!
    const onScoreUpdated = (payload) => {
      if (!payload || !payload.inningsPatch) {
        loadSnapshot();
        return;
      }
      setLive((prev) => {
        if (!prev) return prev;
        const patch = payload.inningsPatch;
        const existingIdx = prev.innings.findIndex(
          (i) => String(i._id) === String(patch._id) || i.inningsNumber === patch.inningsNumber
        );
        const nextInnings = [...prev.innings];
        if (existingIdx >= 0) {
          nextInnings[existingIdx] = { ...nextInnings[existingIdx], ...patch };
        } else {
          nextInnings.push(patch);
        }
        return {
          ...prev,
          match: {
            ...prev.match,
            status: payload.status ?? prev.match.status,
            targetRuns: payload.targetRuns ?? prev.match.targetRuns,
            currentInningsNumber: payload.currentInningsNumber ?? prev.match.currentInningsNumber,
            summary: payload.summary ?? prev.match.summary,
            result: payload.result ?? prev.match.result,
          },
          innings: nextInnings,
        };
      });
    };

    const onMatchCompleted = (payload) => {
      setLive((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          match: {
            ...prev.match,
            status: 'COMPLETED',
            result: payload?.result ?? prev.match.result,
          },
        };
      });
    };

    const onComm = (entry) => setCommentary((prev) => (prev.some((c) => c._id === entry._id) ? prev : [entry, ...prev]));
    const onMvp = (payload) => {
      setLive((prev) => (prev ? { ...prev, mvpLeaderboard: payload } : prev));
    };
    const onMotm = (award) => {
      setLive((prev) => (prev ? { ...prev, manOfTheMatch: award } : prev));
    };

    socket.on('disconnect', onDisconnect);
    socket.on('connect', onConnect);
    socket.on('score:updated', onScoreUpdated);
    socket.on('match:completed', onMatchCompleted);
    socket.on('commentary:added', onComm);
    socket.on('mvp:leaderboard:updated', onMvp);
    socket.on('man-of-the-match:declared', onMotm);
    socket.on('man-of-the-match:overridden', onMotm);

    return () => {
      socket.emit('leave:match', matchId);
      socket.off('disconnect', onDisconnect);
      socket.off('connect', onConnect);
      socket.off('score:updated', onScoreUpdated);
      socket.off('match:completed', onMatchCompleted);
      socket.off('commentary:added', onComm);
      socket.off('mvp:leaderboard:updated', onMvp);
      socket.off('man-of-the-match:declared', onMotm);
      socket.off('man-of-the-match:overridden', onMotm);
    };
  }, [matchId, loadSnapshot]);

  const shareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading) return <PublicLayout><LoadingSkeleton rows={4} /></PublicLayout>;
  if (error || !live?.match) return <PublicLayout><ErrorBanner message={error || 'Match not found'} onRetry={loadSnapshot} /></PublicLayout>;

  const { match, innings, players, mvpLeaderboard, manOfTheMatch, permissions } = live;
  const activeInn = innings[innings.length - 1] || null;
  const teamA = match.teamAId || {};
  const teamB = match.teamBId || {};
  const scoreA = match.summary?.teamAScore || { runs: 0, wickets: 0, overs: '0.0' };
  const scoreB = match.summary?.teamBScore || { runs: 0, wickets: 0, overs: '0.0' };

  const teamNameById = (id) => (String(id) === String(teamA._id) ? teamA.name : teamB.name);
  const currentBatting = activeInn?.scorecard?.batting?.filter((b) => [String(activeInn.strikerId), String(activeInn.nonStrikerId)].includes(String(b.playerId))) || [];
  const currentBowler = activeInn?.scorecard?.bowling?.find((bw) => String(bw.playerId) === String(activeInn.bowlerId));

  const tabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'commentary', label: 'Commentary' },
    { id: 'stats', label: 'Statistics' },
    { id: 'xi', label: 'Playing XI' },
  ];

  return (
    <PublicLayout>
      <div className="space-y-6">
        {/* Hero Scoreboard */}
        <section className="rounded-2xl border border-[#C4C6CF] bg-[#0F2544] p-4 text-white sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D6E3FF]">
              {match.tournamentId?.slug ? (
                <Link to={`/tournaments/${match.tournamentId.slug}`} className="font-semibold hover:underline">
                  {match.tournamentId.name}
                </Link>
              ) : (
                <span className="font-semibold">Single Match</span>
              )}
              <span>·</span>
              <span>{match.venue || 'Venue TBD'}</span>
              <StatusBadge status={match.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {permissions?.canScore && match.status !== 'COMPLETED' && (
                <Link to={`/scorer/matches/${match._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#076C50] px-3 py-1.5 text-xs font-semibold text-white">
                  <ClipboardList className="h-3.5 w-3.5" />
                  Open Scorer
                </Link>
              )}
              {permissions?.canManageMotm && (
                <Link to={`/admin/matches/${match._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25">
                  <Award className="h-3.5 w-3.5" />
                  Manage Match
                </Link>
              )}
              <button onClick={shareUrl} className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Share'}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:mt-5 sm:grid-cols-2 sm:gap-4">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 sm:gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-xs font-bold sm:h-11 sm:w-11 sm:text-sm">{teamA.shortName}</span>
                <span className="truncate text-base font-semibold sm:text-lg">{teamA.name}</span>
              </div>
              <div className="text-right shrink-0">
                <div className="tnum text-2xl font-bold sm:text-4xl">{scoreA.runs}/{scoreA.wickets}</div>
                <div className="tnum text-xs text-[#D6E3FF]">{scoreA.overs} ov</div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 sm:gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-xs font-bold sm:h-11 sm:w-11 sm:text-sm">{teamB.shortName}</span>
                <span className="truncate text-base font-semibold sm:text-lg">{teamB.name}</span>
              </div>
              <div className="text-right shrink-0">
                <div className="tnum text-2xl font-bold sm:text-4xl">{scoreB.runs}/{scoreB.wickets}</div>
                <div className="tnum text-xs text-[#D6E3FF]">{scoreB.overs} ov</div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs text-[#D6E3FF]">
            <div>
              {match.result?.summary ? (
                <span className="font-semibold text-[#9CF1CD]">{match.result.summary}</span>
              ) : match.toss?.winnerTeamId ? (
                <span>Toss: {teamNameById(match.toss.winnerTeamId)} elected to {match.toss.decision?.toLowerCase()}</span>
              ) : (
                <span>{match.format} · {match.oversPerInnings} overs per innings</span>
              )}
            </div>
            {match.status === 'LIVE' && (
              <div className="tnum flex gap-4 font-semibold text-white">
                <span>CRR: {Number(match.summary?.currentRunRate || 0).toFixed(2)}</span>
                {match.targetRuns && (
                  <span>Target: {match.targetRuns} · RRR: {Number(match.summary?.requiredRunRate || 0).toFixed(2)}</span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Show Man of the Match ONLY after the match finishes (zero MVP work during live play) */}
        {(match.status === 'COMPLETED' || match.status === 'ABANDONED') && (
          <ManOfTheMatchPanel award={manOfTheMatch} benchmarks={mvpLeaderboard?.benchmarks} />
        )}

        {/* Tabs */}
        <div className="no-scrollbar scroll-x-touch flex gap-1.5 border-b border-[#C4C6CF] pb-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold cursor-pointer ${tab === t.id ? 'bg-[#0F2544] text-white' : 'text-[#44474E] hover:bg-[#EFEDF0]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'summary' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {activeInn ? (
                <>
                  <div className="rounded-xl border border-[#C4C6CF] bg-white p-3.5 sm:p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold text-[#0F2544]">Current batters &amp; bowler</h2>
                      {socketDisconnected && <StatusBadge status="OFFLINE" label="Reconnecting" />}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                      {currentBatting.map((b) => (
                        <div key={b.playerId} className="rounded-lg bg-[#F5F3F6] px-3.5 py-2.5 text-sm space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-[#0F2544]">
                              {b.name}{String(b.playerId) === String(activeInn.strikerId) ? ' *' : ''}
                            </span>
                            <span className="tnum shrink-0 font-bold text-[#0F2544]">
                              {b.runs} <span className="text-xs font-normal text-[#44474E]">({b.balls})</span>
                            </span>
                          </div>
                          <div className="tnum flex items-center justify-between text-[11px] text-[#44474E]">
                            <span>4s: {b.fours || 0} · 6s: {b.sixes || 0}</span>
                            <span>SR: {Number(b.strikeRate || 0).toFixed(1)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {currentBowler && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E2E5] px-3.5 py-2.5 text-sm">
                        <span className="font-semibold text-[#0F2544]">Bowler: {currentBowler.name}</span>
                        <span className="tnum font-semibold text-[#44474E]">
                          {currentBowler.overs}-{currentBowler.maidens}-{currentBowler.runsConceded}-{currentBowler.wickets}
                          <span className="ml-2 text-xs font-normal">Econ {Number(currentBowler.economy || 0).toFixed(2)}</span>
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#C4C6CF] bg-white p-4 space-y-2.5">
                    <h2 className="text-base font-semibold text-[#0F2544]">Recent deliveries</h2>
                    <DeliveryStrip deliveries={activeInn.scorecard?.recentDeliveries || []} />
                  </div>
                  <ScorecardTable innings={activeInn} teamName={teamNameById(activeInn.battingTeamId)} />
                </>
              ) : (
                <EmptyState title="Match has not started yet" description="Live batters, bowler, and recent deliveries will appear once the first innings begins." />
              )}
            </div>
            <div className="rounded-xl border border-[#C4C6CF] bg-white p-4 space-y-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F2544]">
                <MessageSquare className="h-4 w-4" /> Latest commentary
              </h2>
              {commentary.length === 0 ? (
                <p className="text-sm text-[#44474E]">No commentary yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {commentary.slice(0, 6).map((c) => (
                    <div key={c._id} className="border-b border-[#E3E2E5] pb-2 text-sm last:border-0">
                      <span className="mr-2 font-[Red_Hat_Mono] text-xs font-semibold text-[#0F2544]">{c.overLabel}</span>
                      <span className={c.tag === 'WICKET' ? 'font-semibold text-[#BE123C]' : 'text-[#1B1B1E]'}>{c.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'scorecard' && (
          innings.length === 0 ? (
            <EmptyState title="Scorecard not available yet" />
          ) : (
            <div className="space-y-6">
              {innings.map((inn) => <ScorecardTable key={inn._id} innings={inn} teamName={teamNameById(inn.battingTeamId)} />)}
            </div>
          )
        )}

        {tab === 'commentary' && (
          commentary.length === 0 ? <EmptyState title="No commentary recorded yet" /> : (
            <div className="divide-y divide-[#E3E2E5] rounded-xl border border-[#C4C6CF] bg-white">
              {commentary.map((c) => (
                <div key={c._id} className={`flex items-start gap-3 px-4 py-3 text-sm ${c.tag === 'WICKET' ? 'bg-[#FFE4E6]/40' : ''}`}>
                  <span className="w-12 shrink-0 rounded bg-[#EFEDF0] px-2 py-0.5 text-center font-[Red_Hat_Mono] text-xs font-semibold text-[#0F2544]">
                    {c.overLabel || '-'}
                  </span>
                  <div className="flex-1">
                    <span className={c.tag === 'WICKET' ? 'font-semibold text-[#881337]' : 'text-[#1B1B1E]'}>{c.text}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'stats' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {innings.map((inn) => (
              <div key={inn._id} className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-3">
                <h3 className="text-lg text-[#0F2544]">{teamNameById(inn.battingTeamId)} — Partnerships</h3>
                {(inn.scorecard?.partnerships || []).length === 0 ? (
                  <p className="text-sm text-[#44474E]">No partnership data recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {inn.scorecard.partnerships.map((p, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg bg-[#F5F3F6] px-3 py-2 text-sm">
                        <span>{p.batterAName} &amp; {p.batterBName}</span>
                        <span className="tnum font-bold text-[#0F2544]">{p.runs} ({p.balls}b)</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'xi' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { title: teamA.name, list: match.playingXiTeamA || [] },
              { title: teamB.name, list: match.playingXiTeamB || [] },
            ].map((side) => (
              <div key={side.title} className="rounded-xl border border-[#C4C6CF] bg-white p-5">
                <h3 className="mb-3 text-lg text-[#0F2544]">{side.title}</h3>
                {side.list.length === 0 ? <p className="text-sm text-[#44474E]">Playing XI not announced yet.</p> : (
                  <ul className="divide-y divide-[#E3E2E5] text-sm">
                    {side.list.map((entry) => {
                      const p = players?.[String(entry.playerId)];
                      return (
                        <li key={String(entry.playerId)} className="flex items-center justify-between py-2">
                          <Link to={`/players/${entry.playerId}`} className="font-semibold text-[#0F2544] hover:underline">
                            {p?.fullName || 'Player'}
                          </Link>
                          <div className="flex gap-1.5 text-xs">
                            {entry.isCaptain && <span className="rounded bg-[#0F2544] px-2 py-0.5 font-semibold text-white">C</span>}
                            {entry.isWicketkeeper && <span className="rounded bg-[#076C50] px-2 py-0.5 font-semibold text-white">WK</span>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
