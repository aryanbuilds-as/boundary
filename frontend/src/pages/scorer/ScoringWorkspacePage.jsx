import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Undo2, RefreshCw, ArrowLeftRight, MessageSquare } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js';
import {
  cacheMatchSnapshot,
  getCachedMatchSnapshot,
  enqueueDelivery,
  getQueuedDeliveries,
} from '../../offline/db.js';
import { syncPendingDeliveries } from '../../offline/syncManager.js';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { DeliveryStrip } from '../../components/match/DeliveryStrip.jsx';
import { LoadingSkeleton, ErrorBanner, PermissionDenied, Modal } from '../../components/common/UIStates.jsx';
import { newClientEventId } from '../../utils/format.js';

export function ScoringWorkspacePage() {
  const { matchId } = useParams();
  const isOnline = useOnlineStatus();
  const [live, setLive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingSaves, setPendingSaves] = useState(0);
  const pendingCountRef = useRef(0);
  const syncChainRef = useRef(Promise.resolve());
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Offline sync state
  const [queued, setQueued] = useState([]);
  const [syncing, setSyncing] = useState(false);

  // Active selections
  const [strikerId, setStrikerId] = useState('');
  const [nonStrikerId, setNonStrikerId] = useState('');
  const [bowlerId, setBowlerId] = useState('');

  // Start innings form
  const [startBatTeam, setStartBatTeam] = useState('');

  // Modals
  const [wicketOpen, setWicketOpen] = useState(false);
  const [wicketForm, setWicketForm] = useState({
    type: 'BOWLED',
    dismissedPlayerId: '',
    fielderId: '',
    isDirectHit: false,
    incomingBatterId: '',
    completedRuns: 0,
    runType: 'bat', // 'bat' | 'bye' | 'legBye' | 'wide' | 'noBall'
    incomingBatterOnStrike: 'auto', // 'auto' | 'yes' | 'no'
  });
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [extrasForm, setExtrasForm] = useState({ kind: 'wide', runs: 1, batterRuns: 0 });
  const [overthrowOpen, setOverthrowOpen] = useState(false);
  const [overthrowForm, setOverthrowForm] = useState({ runType: 'bat', originalRuns: 2, overthrowRuns: 1 });
  const [commOpen, setCommOpen] = useState(false);
  const [commText, setCommText] = useState('');
  // Retired hurt modal
  const [retiredOpen, setRetiredOpen] = useState(false);
  const [retiredForm, setRetiredForm] = useState({ batterPlayerId: '', incomingBatterId: '', reason: '' });
  // End-of-over bowler change modal
  const [nextBowlerOpen, setNextBowlerOpen] = useState(false);
  const [overSummary, setOverSummary] = useState({ completedOver: 0, prevBowlerId: '', nextStrikerId: '', nextNonStrikerId: '' });
  const [selectedNextBowlerId, setSelectedNextBowlerId] = useState('');

  const refreshQueue = useCallback(async () => {
    const items = await getQueuedDeliveries(matchId);
    setQueued(items);
  }, [matchId]);

  const loadSnapshot = useCallback(async () => {
    try {
      const res = await api.get(`/matches/${matchId}/live`);
      const d = res.data.data;
      setLive(d);
      await cacheMatchSnapshot(matchId, d);
      const inn = d.innings?.[d.innings.length - 1];
      if (inn && inn.status === 'COMPLETED' && d.innings.length === 1) {
        // Transition to Start Innings 2: lock batting team to Innings 1's bowling team and clear stale player selections
        setStartBatTeam(String(inn.bowlingTeamId));
        setStrikerId('');
        setNonStrikerId('');
        setBowlerId('');
      } else if (inn) {
        setStrikerId(inn.strikerId ? String(inn.strikerId) : '');
        setNonStrikerId(inn.nonStrikerId ? String(inn.nonStrikerId) : '');
        setBowlerId(inn.bowlerId ? String(inn.bowlerId) : '');
      }
      if (!inn && !startBatTeam && d.match?.teamAId?._id) setStartBatTeam(String(d.match.teamAId._id));
      setError('');
    } catch (err) {
      const cached = await getCachedMatchSnapshot(matchId);
      if (cached?.payload) {
        setLive(cached.payload);
        setError('Offline mode: loaded cached match snapshot.');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [matchId, startBatTeam]);

  useEffect(() => {
    loadSnapshot();
    refreshQueue();
  }, [loadSnapshot, refreshQueue]);

  // Auto-sync when coming back online
  useEffect(() => {
    if (isOnline && queued.some((q) => q.status === 'PENDING')) {
      handleSync();
    }
  }, [isOnline]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await syncPendingDeliveries(matchId);
      await refreshQueue();
      if (res.syncedCount > 0) {
        setToast(`Synced ${res.syncedCount} queued deliver${res.syncedCount === 1 ? 'y' : 'ies'}.`);
        await loadSnapshot();
      }
      if (res.conflictCount > 0) {
        setError(`${res.conflictCount} queued event(s) require conflict review.`);
      }
    } finally {
      setSyncing(false);
    }
  };

  // Helper: patch local `live` state directly from API mutation responses (eliminates redundant GET /live round-trips)
  const patchLiveFromResponse = useCallback((data, { preserveTeams = true } = {}) => {
    const updatedInn = data?.innings;
    const updatedMatch = data?.match;
    const st = data?.state;
    if (!updatedInn && !updatedMatch) return false;

    setLive((prev) => {
      if (!prev) return prev;
      const nextInnings = [...(prev.innings || [])];
      if (updatedInn) {
        const idx = nextInnings.findIndex(
          (i) => String(i._id) === String(updatedInn._id) || i.inningsNumber === updatedInn.inningsNumber
        );
        if (idx >= 0) {
          nextInnings[idx] = { ...nextInnings[idx], ...updatedInn };
        } else {
          nextInnings.push(updatedInn);
        }
      }
      // Preserve populated team objects (teamAId, teamBId, tournamentId) when backend returns raw ObjectIds
      const nextMatch = updatedMatch
        ? {
            ...prev.match,
            ...updatedMatch,
            teamAId: preserveTeams && typeof updatedMatch.teamAId !== 'object' ? prev.match.teamAId : updatedMatch.teamAId ?? prev.match.teamAId,
            teamBId: preserveTeams && typeof updatedMatch.teamBId !== 'object' ? prev.match.teamBId : updatedMatch.teamBId ?? prev.match.teamBId,
            tournamentId: preserveTeams && typeof updatedMatch.tournamentId !== 'object' ? prev.match.tournamentId : updatedMatch.tournamentId ?? prev.match.tournamentId,
          }
        : prev.match;

      const updated = { ...prev, match: nextMatch, innings: nextInnings };
      cacheMatchSnapshot(matchId, updated).catch(() => {});
      return updated;
    });

    const latestInn = updatedInn;
    if (latestInn && latestInn.status === 'COMPLETED' && latestInn.inningsNumber === 1) {
      setStartBatTeam(String(latestInn.bowlingTeamId));
      setStrikerId('');
      setNonStrikerId('');
      setBowlerId('');
    } else if (st) {
      setStrikerId(String(st.strikerId || latestInn?.strikerId || ''));
      setNonStrikerId(String(st.nonStrikerId || latestInn?.nonStrikerId || ''));
      setBowlerId(String(st.bowlerId || latestInn?.bowlerId || ''));
    } else if (latestInn) {
      setStrikerId(latestInn.strikerId ? String(latestInn.strikerId) : '');
      setNonStrikerId(latestInn.nonStrikerId ? String(latestInn.nonStrikerId) : '');
      setBowlerId(latestInn.bowlerId ? String(latestInn.bowlerId) : '');
    }
    return true;
  }, [matchId]);

  const recordBall = async (payload) => {
    const activeInn = live?.innings?.[live.innings.length - 1];
    if (!activeInn) {
      setError('Start an innings first.');
      return;
    }
    const eventPayload = {
      clientEventId: newClientEventId('ball'),
      inningsId: String(activeInn._id),
      strikerId: strikerId || undefined,
      nonStrikerId: nonStrikerId || undefined,
      bowlerId: bowlerId || undefined,
      ...payload,
    };

    setBusy(true);
    setError('');
    setToast('');

    if (!isOnline) {
      await enqueueDelivery(matchId, eventPayload);
      await refreshQueue();
      setToast('Saved offline to queue. Will sync automatically when online.');
      setBusy(false);
      return;
    }

    // Optimistic UI update for standard legal run buttons (0-6) so umpire sees instant feedback (<16ms)
    const isSimpleRun =
      typeof payload.batterRuns === 'number' &&
      !payload.wicket &&
      !payload.isWide &&
      !payload.isNoBall &&
      !payload.extras &&
      !payload.retiredHurt;

    const prevLiveSnapshot = live;
    const prevStriker = strikerId;
    const prevNonStriker = nonStrikerId;
    const prevBowler = bowlerId;

    if (isSimpleRun) {
      const runs = payload.batterRuns;
      const nextLegalBalls = (activeInn.legalBalls || 0) + 1;
      const nextTotalRuns = (activeInn.totalRuns || 0) + runs;
      const nextOversStr = `${Math.floor(nextLegalBalls / 6)}.${nextLegalBalls % 6}`;
      const nextCrr = nextLegalBalls > 0 ? Number(((nextTotalRuns / nextLegalBalls) * 6).toFixed(2)) : 0;
      const nextBallInOver = ((activeInn.legalBalls || 0) % 6) + 1;
      const nextOverNum = Math.floor((activeInn.legalBalls || 0) / 6);
      const isOverEnd = nextLegalBalls % 6 === 0;
      const swapForRuns = runs % 2 === 1;
      const shouldSwap = swapForRuns !== isOverEnd;

      const optDelivery = {
        deliveryId: eventPayload.clientEventId,
        sequenceNumber: (activeInn.lastSequenceNumber || 0) + 1,
        overLabel: `${nextOverNum}.${nextBallInOver}`,
        badgeLabel: runs === 0 ? '•' : String(runs),
        isSix: runs === 6,
        isFour: runs === 4,
        isWicket: false,
        isExtra: false,
      };

      setLive((prev) => {
        if (!prev) return prev;
        const nextInnings = prev.innings.map((inn) => {
          if (String(inn._id) !== String(activeInn._id)) return inn;

          // Optimistically update striker individual batting stats (runs, balls, 4s, 6s, SR)
          const prevBatting = inn.scorecard?.batting || [];
          const hasStriker = prevBatting.some((b) => String(b.playerId) === String(prevStriker));
          const nextBatting = hasStriker
            ? prevBatting.map((b) => {
                if (String(b.playerId) !== String(prevStriker)) return b;
                const bRuns = (b.runs || 0) + runs;
                const bBalls = (b.balls || 0) + 1;
                return {
                  ...b,
                  runs: bRuns,
                  balls: bBalls,
                  fours: (b.fours || 0) + (runs === 4 ? 1 : 0),
                  sixes: (b.sixes || 0) + (runs === 6 ? 1 : 0),
                  strikeRate: bBalls > 0 ? Number(((bRuns / bBalls) * 100).toFixed(1)) : 0,
                };
              })
            : [
                ...prevBatting,
                {
                  playerId: prevStriker,
                  name: prev.players?.[String(prevStriker)]?.fullName || 'Batter',
                  runs,
                  balls: 1,
                  fours: runs === 4 ? 1 : 0,
                  sixes: runs === 6 ? 1 : 0,
                  strikeRate: runs * 100,
                  isOut: false,
                  isRetiredHurt: false,
                },
              ];

          // Optimistically update bowler figures (overs, runsConceded, economy)
          const prevBowling = inn.scorecard?.bowling || [];
          const hasBowler = prevBowling.some((bw) => String(bw.playerId) === String(prevBowler));
          const nextBowling = hasBowler
            ? prevBowling.map((bw) => {
                if (String(bw.playerId) !== String(prevBowler)) return bw;
                const bwBalls = (bw.legalBalls ?? (Math.floor(Number(bw.overs || 0)) * 6 + Math.round((Number(bw.overs || 0) % 1) * 10))) + 1;
                const bwRuns = (bw.runsConceded || 0) + runs;
                return {
                  ...bw,
                  legalBalls: bwBalls,
                  overs: `${Math.floor(bwBalls / 6)}.${bwBalls % 6}`,
                  runsConceded: bwRuns,
                  economy: bwBalls > 0 ? Number(((bwRuns / bwBalls) * 6).toFixed(2)) : 0,
                };
              })
            : prevBowling;

          return {
            ...inn,
            totalRuns: nextTotalRuns,
            legalBalls: nextLegalBalls,
            strikerId: shouldSwap ? prevNonStriker : prevStriker,
            nonStrikerId: shouldSwap ? prevStriker : prevNonStriker,
            scorecard: {
              ...inn.scorecard,
              batting: nextBatting,
              bowling: nextBowling,
              recentDeliveries: [...(inn.scorecard?.recentDeliveries || []).slice(-11), optDelivery],
            },
          };
        });
        return {
          ...prev,
          innings: nextInnings,
          match: {
            ...prev.match,
            summary: {
              ...prev.match.summary,
              currentRunRate: nextCrr,
              runsNeeded: activeInn.targetRuns ? Math.max(0, activeInn.targetRuns - nextTotalRuns) : prev.match.summary?.runsNeeded,
              ballsRemaining: Math.max(0, (activeInn.oversLimit || 20) * 6 - nextLegalBalls),
              overs: nextOversStr,
            },
          },
        };
      });
      if (shouldSwap) {
        setStrikerId(prevNonStriker);
        setNonStrikerId(prevStriker);
      }

      // Check end-of-over optimistically so the bowler modal pops IMMEDIATELY on ball 6 too!
      const isLastBall = nextLegalBalls >= (activeInn.oversLimit || 20) * 6;
      if (isOverEnd && !isLastBall && !activeInn.targetRuns) {
        setOverSummary({
          completedOver: Math.floor(nextLegalBalls / 6),
          prevBowlerId: String(prevBowler),
          nextStrikerId: String(shouldSwap ? prevNonStriker : prevStriker),
          nextNonStrikerId: String(shouldSwap ? prevStriker : prevNonStriker),
        });
        setSelectedNextBowlerId('');
        setNextBowlerOpen(true);
      }

      // Non-blocking FIFO background save: umpire can tap the next ball IMMEDIATELY without waiting!
      pendingCountRef.current += 1;
      setPendingSaves(pendingCountRef.current);
      setToast(`Saved locally · syncing (${pendingCountRef.current})…`);

      syncChainRef.current = syncChainRef.current
        .then(async () => {
          try {
            const res = await api.post(`/matches/${matchId}/deliveries`, eventPayload);
            const data = res.data.data;
            const st = data?.state;
            pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
            setPendingSaves(pendingCountRef.current);

            // Only patch React state from server when no newer optimistic taps are still in flight
            if (pendingCountRef.current === 0) {
              patchLiveFromResponse(data);
              setToast('All balls saved.');
              if (st?.overJustCompleted && !st?.isCompleted && !nextBowlerOpen) {
                setOverSummary({
                  completedOver: Math.floor((st.legalBalls || 0) / 6),
                  prevBowlerId: String(prevBowler || st.bowlerId || ''),
                  nextStrikerId: String(st.strikerId || ''),
                  nextNonStrikerId: String(st.nonStrikerId || ''),
                });
                setSelectedNextBowlerId('');
                setNextBowlerOpen(true);
              }
            }
          } catch (err) {
            pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
            setPendingSaves(pendingCountRef.current);
            if (!err.response) {
              await enqueueDelivery(matchId, eventPayload);
              await refreshQueue();
              setToast('Connection dropped — queued safely offline.');
            } else {
              setError(getErrorMessage(err));
              await loadSnapshot();
            }
          }
        })
        .catch(() => {});

      setBusy(false);
      return;
    }

    // Complex events (Wicket, Extras, Overthrow, Retired hurt): wait for any in-flight FIFO saves first
    setBusy(true);
    try {
      await syncChainRef.current;
      const res = await api.post(`/matches/${matchId}/deliveries`, eventPayload);
      const data = res.data.data;
      const st = data?.state;
      const usedBowler = prevBowler || (st?.bowlerId ? String(st.bowlerId) : '');

      // Patch state directly from server response — NO redundant GET /live!
      if (!patchLiveFromResponse(data)) {
        await loadSnapshot();
      }

      if (st?.overJustCompleted && !st?.isCompleted) {
        setOverSummary({
          completedOver: Math.floor((st.legalBalls || 0) / 6),
          prevBowlerId: String(usedBowler),
          nextStrikerId: String(st.strikerId || ''),
          nextNonStrikerId: String(st.nonStrikerId || ''),
        });
        setSelectedNextBowlerId('');
        setNextBowlerOpen(true);
        setToast(`Over ${Math.floor((st.legalBalls || 0) / 6)} complete! Strike swapped — select the next bowler.`);
      } else {
        setToast('Delivery recorded.');
      }
    } catch (err) {
      if (!err.response) {
        // Network dropped mid-request -> queue safely with SAME clientEventId!
        await enqueueDelivery(matchId, eventPayload);
        await refreshQueue();
        setToast('Connection dropped — delivery queued safely offline.');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const startInnings = async () => {
    const match = live.match;
    const innNumber = (live.innings?.length || 0) + 1;
    const inn1 = live.innings?.[0];
    const batId = innNumber === 2 && inn1 ? String(inn1.bowlingTeamId) : (startBatTeam || String(match.teamAId._id));
    const bowlId = batId === String(match.teamAId._id) ? String(match.teamBId._id) : String(match.teamAId._id);
    if (!strikerId || !nonStrikerId || !bowlerId) {
      setError('Select striker, non-striker, and opening bowler.');
      return;
    }
    if (strikerId === nonStrikerId) {
      setError('Striker and non-striker must be different players.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post(`/matches/${matchId}/innings`, {
        inningsNumber: innNumber,
        battingTeamId: batId,
        bowlingTeamId: bowlId,
        strikerId,
        nonStrikerId,
        bowlerId,
        oversLimit: match.oversPerInnings,
      });
      if (!patchLiveFromResponse(res.data.data)) {
        await loadSnapshot();
      }
      setToast(`Innings ${innNumber} started.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const undoLast = async () => {
    setBusy(true);
    try {
      await syncChainRef.current;
      const inn = live?.innings?.[live.innings.length - 1];
      const last = inn?.scorecard?.recentDeliveries?.slice(-1)[0];
      if (!last?.deliveryId) return;
      if (String(last.deliveryId).startsWith('ball_')) {
        await loadSnapshot();
        setToast('Synced — tap Undo again if you still want to undo the last ball.');
        return;
      }
      if (!window.confirm(`Undo delivery ${last.overLabel} (${last.badgeLabel})? Score will recalculate.`)) return;
      const res = await api.post(`/matches/${matchId}/deliveries/${last.deliveryId}/undo`, { reason: 'Undo last ball from scoring console' });
      if (!patchLiveFromResponse(res.data.data)) {
        await loadSnapshot();
      }
      setToast('Last delivery undone.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const goBackToInnings1 = async () => {
    if (!window.confirm('Go back to Innings 1? You can undo/fix the last delivery of Innings 1 before restarting Innings 2.')) return;
    setBusy(true);
    setError('');
    setToast('');
    try {
      const res = await api.post(`/matches/${matchId}/innings/reopen-previous`);
      // Remove Innings 2 locally and restore reopened Innings 1 directly from response
      if (res.data.data?.innings) {
        setLive((prev) => {
          if (!prev) return prev;
          const nextInnings = [res.data.data.innings];
          const nextMatch = {
            ...prev.match,
            ...res.data.data.match,
            teamAId: prev.match.teamAId,
            teamBId: prev.match.teamBId,
            tournamentId: prev.match.tournamentId,
          };
          return { ...prev, match: nextMatch, innings: nextInnings };
        });
        setStrikerId(res.data.data.innings.strikerId ? String(res.data.data.innings.strikerId) : '');
        setNonStrikerId(res.data.data.innings.nonStrikerId ? String(res.data.data.innings.nonStrikerId) : '');
        setBowlerId(res.data.data.innings.bowlerId ? String(res.data.data.innings.bowlerId) : '');
      } else {
        await loadSnapshot();
      }
      setToast('Returned to Innings 1. Click "Undo last" if you need to edit the closing delivery.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitCommentary = async (e) => {
    e.preventDefault();
    if (!commText.trim()) return;
    const inn = live?.innings?.[live.innings.length - 1];
    await api.post(`/matches/${matchId}/commentary`, {
      text: commText.trim(),
      inningsId: inn?._id,
      overLabel: inn ? `${Math.floor((inn.legalBalls || 0) / 6)}.${(inn.legalBalls || 0) % 6}` : '',
    });
    setCommText('');
    setCommOpen(false);
    setToast('Commentary posted.');
  };

  if (loading) return <div className="p-6"><LoadingSkeleton rows={4} /></div>;
  if (!live?.match) return <div className="p-6"><ErrorBanner message={error || 'Match not found'} /></div>;
  if (!live.permissions?.canScore) {
    return (
      <div className="min-h-screen bg-[#FFF8F3] p-6">
        <PermissionDenied message="You do not have active scoring permission for this match." action={<Link to="/scorer" className="rounded-lg bg-[#2A1742] px-4 py-2 text-sm font-semibold text-white">Back to Scorer Dashboard</Link>} />
      </div>
    );
  }

  const { match, innings, players, squadTeamA = [], squadTeamB = [] } = live;
  const activeInn = innings[innings.length - 1] || null;
  const isCompletedInnings = !activeInn || activeInn.status === 'COMPLETED';
  const teamA = match.teamAId || {};
  const teamB = match.teamBId || {};
  const xiPlayersA = (match.playingXiTeamA || []).map((e) => players?.[String(e.playerId)]).filter(Boolean);
  const xiPlayersB = (match.playingXiTeamB || []).map((e) => players?.[String(e.playerId)]).filter(Boolean);
  const squadPlayersA = squadTeamA.map((id) => players?.[String(id)]).filter(Boolean);
  const squadPlayersB = squadTeamB.map((id) => players?.[String(id)]).filter(Boolean);

  // Use Playing XI when set, otherwise fall back cleanly to the full team squad
  const allTeamA = xiPlayersA.length > 0 ? xiPlayersA : squadPlayersA;
  const allTeamB = xiPlayersB.length > 0 ? xiPlayersB : squadPlayersB;
  const usingSquadFallback = xiPlayersA.length === 0 || xiPlayersB.length === 0;

  const nextInningsNumber = (innings.length || 0) + 1;
  const inn1Completed = innings.length === 1 && innings[0]?.status === 'COMPLETED';
  const batTeamId = !isCompletedInnings
    ? String(activeInn.battingTeamId)
    : inn1Completed
      ? String(innings[0].bowlingTeamId)
      : startBatTeam || String(teamA._id);
  const batTeamObj = batTeamId === String(teamA._id) ? teamA : teamB;
  const bowlTeamObj = batTeamId === String(teamA._id) ? teamB : teamA;
  const battingOptions = batTeamId === String(teamA._id) ? allTeamA : allTeamB;
  const bowlingOptions = batTeamId === String(teamA._id) ? allTeamB : allTeamA;

  // Track batting status for strict crease-lock & out/retired-hurt rules
  const battingRecords = activeInn?.scorecard?.batting || [];
  const battingStatsMap = new Map(battingRecords.map((b) => [String(b.playerId), b]));
  const outBatterIds = new Set(battingRecords.filter((b) => b.isOut).map((b) => String(b.playerId)));
  const retiredHurtIds = new Set(battingRecords.filter((b) => b.isRetiredHurt && !b.isOut).map((b) => String(b.playerId)));
  const creaseBatterIds = new Set([strikerId, nonStrikerId].filter(Boolean).map(String));
  const creaseBatters = [
    battingOptions.find((p) => String(p._id) === String(strikerId)),
    battingOptions.find((p) => String(p._id) === String(nonStrikerId)),
  ].filter(Boolean);
  // Incoming batter can ONLY be unbatted OR previously retired hurt (never currently batting or OUT)
  const eligibleIncomingBatters = battingOptions.filter(
    (p) => !creaseBatterIds.has(String(p._id)) && !outBatterIds.has(String(p._id))
  );
  const strikerStat = battingStatsMap.get(String(strikerId));
  const nonStrikerStat = battingStatsMap.get(String(nonStrikerId));
  const bowlerStat = (activeInn?.scorecard?.bowling || []).find((bw) => String(bw.playerId) === String(bowlerId));

  const hasConflict = queued.some((q) => q.status === 'CONFLICT');
  const syncBadgeStatus = !isOnline ? 'OFFLINE' : syncing || pendingSaves > 0 ? 'SYNCING' : hasConflict ? 'CONFLICT' : queued.length > 0 ? 'PENDING' : 'SYNCED';

  return (
    <div className="safe-bottom min-h-[100dvh] bg-[#FFF8F3] pb-10">
      {/* Minimal top bar */}
      <header className="safe-top sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#E5D8C6] bg-white/95 backdrop-blur-md px-3 py-2.5 text-[#211B10] sm:px-4 sm:py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link to="/scorer" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF2E1] text-[#2A1742] hover:bg-[#FAECDB]" aria-label="Back to scorer dashboard">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="truncate font-[Fredoka] text-sm font-semibold text-[#2A1742]">{teamA.shortName} vs {teamB.shortName}</div>
            <div className="truncate text-[11px] text-[#44474E]">{match.tournamentId?.name || 'Single Match'}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            status={syncBadgeStatus}
            label={
              pendingSaves > 0
                ? `Saving (${pendingSaves})`
                : queued.length > 0
                  ? `${syncBadgeStatus === 'PENDING' ? 'Sync pending' : syncBadgeStatus} (${queued.length})`
                  : undefined
            }
          />
          {queued.length > 0 && isOnline && (
            <button onClick={handleSync} disabled={syncing} className="rounded-full bg-[#FFF2E1] p-2 text-[#2A1742] hover:bg-[#FAECDB] cursor-pointer" aria-label="Sync queued events">
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-3.5 p-3 sm:space-y-4 sm:p-4">
        <ErrorBanner message={error} onRetry={loadSnapshot} />
        {toast && <div className="rounded-full border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-2 text-xs font-semibold text-[#064E3B]">{toast}</div>}

        {/* Live scoreboard */}
        {activeInn && (
          <section className="rounded-3xl bg-gradient-to-br from-[#230E36] via-[#6B1253] to-[#C92347] p-4 text-white shadow-[0_20px_50px_-15px_rgba(35,14,54,0.45)] sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-0.5 font-semibold text-white">
                <span className="h-2 w-2 rounded-full bg-[#FBBF24]" aria-hidden="true" />
                Innings {activeInn.inningsNumber} · {String(activeInn.battingTeamId) === String(teamA._id) ? teamA.name : teamB.name}
              </span>
              <span className="tnum font-semibold text-[#FDE68A]">
                CRR: {Number(match.summary?.currentRunRate || 0).toFixed(2)}
                {activeInn.targetRuns ? ` · Target ${activeInn.targetRuns}` : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[#EAB308] bg-[#FFF8F3] px-4 py-3.5 text-[#211B10] sm:px-5 sm:py-4">
              <div>
                <div className="tnum text-4xl font-bold text-[#2A1742] sm:text-5xl">
                  {activeInn.totalRuns}/{activeInn.wickets}
                </div>
                <div className="tnum mt-0.5 text-xs font-semibold text-[#44474E] sm:text-sm">
                  {Math.floor((activeInn.legalBalls || 0) / 6)}.{(activeInn.legalBalls || 0) % 6} / {activeInn.oversLimit} overs
                </div>
              </div>
              {activeInn.targetRuns && (
                <div className="tnum text-right text-xs sm:text-sm">
                  <div className="font-bold text-[#B02D21]">
                    Need {match.summary?.runsNeeded ?? 0} off {match.summary?.ballsRemaining ?? 0}b
                  </div>
                  {match.summary?.requiredRunRate != null && (
                    <div className="font-semibold text-[#44474E]">
                      RRR: {Number(match.summary.requiredRunRate).toFixed(2)}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white/10 p-2.5 backdrop-blur-sm">
              <DeliveryStrip deliveries={activeInn.scorecard?.recentDeliveries || []} />
            </div>
          </section>
        )}

        {/* Match Completed Banner */}
        {match.status === 'COMPLETED' ? (
          <div className="rounded-2xl border-2 border-[#006C4A] bg-[#D1FAE5] p-6 text-center text-[#064E3B] space-y-2">
            <h2 className="text-2xl">Match Completed</h2>
            <p className="font-semibold">{match.result?.summary}</p>
            <p className="text-xs">Man of the Match has been automatically calculated and published in the public Match Centre.</p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              <Link to={`/matches/${matchId}`} className="rounded-lg bg-[#2A1742] px-4 py-2 text-sm font-semibold text-white">Open Match Centre</Link>
              <Link to={`/admin/matches/${matchId}`} className="rounded-lg border border-[#064E3B] px-4 py-2 text-sm font-semibold">Admin View</Link>
            </div>
          </div>
        ) : isCompletedInnings ? (
          /* Start Innings Setup */
          <section className="rounded-2xl border border-[#E5D8C6] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl text-[#2A1742]">Start Innings {(live.innings?.length || 0) + 1}</h2>
              {inn1Completed && (
                <Button variant="secondary" size="sm" disabled={busy} onClick={goBackToInnings1}>
                  <ArrowLeft className="h-4 w-4" /> Back to Innings 1
                </Button>
              )}
            </div>
            {usingSquadFallback && (battingOptions.length > 0 || bowlingOptions.length > 0) && (
              <p className="rounded-lg bg-[#E0F2FE] px-3 py-2 text-xs text-[#0C4A6E]">
                Playing XI isn&apos;t locked yet — showing full team squads so you can start right away.
              </p>
            )}
            {(battingOptions.length === 0 || bowlingOptions.length === 0) && (
              <p className="rounded-lg bg-[#FEF3C7] px-3 py-2 text-xs text-[#78350F]">
                One or both teams have no players added yet. Add players in Tournament Management before starting the innings.
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Batting team</label>
                {nextInningsNumber === 2 && inn1Completed ? (
                  <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] px-3 py-2 text-sm font-semibold text-[#064E3B]">
                    {batTeamObj.name} <span className="font-normal">(vs {bowlTeamObj.name} bowling · Target {match.targetRuns})</span>
                  </div>
                ) : (
                  <select
                    value={startBatTeam}
                    onChange={(e) => {
                      setStartBatTeam(e.target.value);
                      setStrikerId('');
                      setNonStrikerId('');
                      setBowlerId('');
                    }}
                    className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm"
                  >
                    <option value={String(teamA._id)}>{teamA.name}</option>
                    <option value={String(teamB._id)}>{teamB.name}</option>
                  </select>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Opening bowler</label>
                <select value={bowlerId} onChange={(e) => setBowlerId(e.target.value)} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                  <option value="">Select bowler...</option>
                  {bowlingOptions.map((p) => <option key={p._id} value={p._id}>{p.fullName}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Striker</label>
                <select value={strikerId} onChange={(e) => setStrikerId(e.target.value)} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                  <option value="">Select striker...</option>
                  {battingOptions.map((p) => <option key={p._id} value={p._id}>{p.fullName}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Non-striker</label>
                <select value={nonStrikerId} onChange={(e) => setNonStrikerId(e.target.value)} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                  <option value="">Select non-striker...</option>
                  {battingOptions.map((p) => <option key={p._id} value={p._id}>{p.fullName}</option>)}
                </select>
              </div>
            </div>
            <Button onClick={startInnings} loading={busy} size="lg" className="w-full">Start Innings</Button>
          </section>
        ) : (
          /* Live Ball-by-Ball Scoring Controls */
          <>
            <section className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5D8C6] bg-white p-3 sm:grid-cols-3">
              {/* Locked Striker Card (cannot change mid-innings except via Wicket or Retired Hurt) */}
              <div className="rounded-lg border border-[#2A1742]/30 bg-[#FFF2E1] px-3 py-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#44474E]">
                  <span>Striker (locked)</span>
                  <span className="tnum text-[#2A1742]">
                    {strikerStat ? `${strikerStat.runs}(${strikerStat.balls})` : '0(0)'}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-sm font-bold text-[#2A1742]">
                  {players?.[strikerId]?.fullName || 'Batter'} *
                </div>
                <div className="tnum mt-0.5 text-[11px] text-[#44474E]">
                  4s: {strikerStat?.fours || 0} · 6s: {strikerStat?.sixes || 0} · SR {Number(strikerStat?.strikeRate || 0).toFixed(1)}
                </div>
              </div>

              {/* Locked Non-striker Card */}
              <div className="rounded-lg border border-[#E5D8C6] bg-[#FFF2E1] px-3 py-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#44474E]">
                  <span>Non-striker (locked)</span>
                  <span className="tnum text-[#211B10]">
                    {nonStrikerStat ? `${nonStrikerStat.runs}(${nonStrikerStat.balls})` : '0(0)'}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-[#211B10]">
                  {players?.[nonStrikerId]?.fullName || 'Batter'}
                </div>
                <div className="tnum mt-0.5 text-[11px] text-[#44474E]">
                  4s: {nonStrikerStat?.fours || 0} · 6s: {nonStrikerStat?.sixes || 0} · SR {Number(nonStrikerStat?.strikeRate || 0).toFixed(1)}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#44474E]">
                  <label htmlFor="live-bowler-select">Bowler</label>
                  {bowlerStat && (
                    <span className="tnum text-[#2A1742]">
                      {bowlerStat.overs}-{bowlerStat.maidens}-{bowlerStat.runsConceded}-{bowlerStat.wickets}
                    </span>
                  )}
                </div>
                <select id="live-bowler-select" value={bowlerId} onChange={(e) => setBowlerId(e.target.value)} className="w-full rounded-lg border border-[#E5D8C6] px-2.5 py-2 text-sm font-semibold">
                  {bowlingOptions.map((p) => <option key={p._id} value={p._id}>{p.fullName}</option>)}
                </select>
              </div>
              <p className="text-[11px] text-[#44474E] sm:col-span-3">
                Batters stay locked once an innings starts — replace only via <strong>WICKET</strong> (cannot return) or <strong>Retired hurt</strong> (can bat again later).
              </p>
              {activeInn.inningsNumber === 2 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDE2D3] pt-2 sm:col-span-3">
                  {(activeInn.scorecard?.recentDeliveries?.length || 0) === 0 ? (
                    <>
                      <span className="text-xs text-[#44474E]">No balls recorded in Innings 2 yet — you can still return to edit Innings 1.</span>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={goBackToInnings1}>
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Innings 1
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs text-[#44474E]">
                      Innings 1 is locked while Innings 2 has recorded deliveries. Undo all Innings 2 deliveries to go back to Innings 1.
                    </span>
                  )}
                </div>
              )}
              {activeInn.inningsNumber === 1 && activeInn.legalBalls >= activeInn.oversLimit * 6 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-xs text-[#78350F] sm:col-span-3">
                  <span>Innings 1 was reopened at its overs limit. Click <strong>Undo last</strong> to remove the final ball before recording a replacement.</span>
                </div>
              )}
            </section>

            {/* Primary Large Touch Run Pad */}
            <section className="rounded-2xl border border-[#E5D8C6] bg-white p-4 space-y-3">
              <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-7">
                {[0, 1, 2, 3, 4, 5, 6].map((runs) => (
                  <button
                    key={runs}
                    type="button"
                    disabled={busy}
                    onClick={() => recordBall({ batterRuns: runs })}
                    className={`tnum flex min-h-[58px] sm:min-h-[64px] items-center justify-center rounded-xl border text-2xl font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                      runs === 4
                        ? 'bg-[#006C4A] text-white border-[#006C4A] hover:bg-[#05523D]'
                        : runs === 6
                          ? 'bg-[#2A1742] text-white border-[#2A1742] hover:bg-[#230E36]'
                          : 'bg-[#FFF2E1] text-[#2A1742] border-[#E5D8C6] hover:bg-[#F4E6D5]'
                    }`}
                  >
                    {runs}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setWicketForm({
                      type: 'BOWLED',
                      dismissedPlayerId: strikerId,
                      fielderId: '',
                      isDirectHit: false,
                      incomingBatterId: '',
                      completedRuns: 0,
                      runType: 'bat',
                      incomingBatterOnStrike: 'auto',
                    });
                    setWicketOpen(true);
                  }}
                  className="min-h-[50px] sm:min-h-[54px] rounded-xl bg-[#B02D21] text-sm font-bold text-white transition-transform active:scale-95 hover:bg-[#8E120D] cursor-pointer"
                >
                  WICKET
                </button>
                {[
                  { kind: 'wide', label: 'Wide' },
                  { kind: 'noBall', label: 'No-ball' },
                  { kind: 'bye', label: 'Bye' },
                  { kind: 'legBye', label: 'Leg-bye' },
                ].map((ex) => (
                  <button
                    key={ex.kind}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setExtrasForm({ kind: ex.kind, runs: 1, batterRuns: 0 });
                      setExtrasOpen(true);
                    }}
                    className="min-h-[50px] sm:min-h-[54px] rounded-xl border border-[#FDE68A] bg-[#FEF3C7] text-sm font-bold text-[#78350F] transition-transform active:scale-95 hover:bg-[#FDE68A] cursor-pointer"
                  >
                    {ex.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setOverthrowForm({ runType: 'bat', originalRuns: 2, overthrowRuns: 1 });
                    setOverthrowOpen(true);
                  }}
                  className="min-h-[50px] sm:min-h-[54px] rounded-xl border border-[#BFDBFE] bg-[#E0F2FE] text-sm font-bold text-[#0C4A6E] transition-transform active:scale-95 hover:bg-[#BFDBFE] cursor-pointer"
                >
                  Overthrow
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EDE2D3] sm:grid-cols-5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || eligibleIncomingBatters.length === 0}
                  onClick={() => {
                    setRetiredForm({ batterPlayerId: strikerId, incomingBatterId: eligibleIncomingBatters[0]?._id || '', reason: '' });
                    setRetiredOpen(true);
                  }}
                >
                  Retired hurt
                </Button>
                <Button variant="secondary" size="sm" onClick={undoLast} disabled={busy}>
                  <Undo2 className="h-4 w-4" /> Undo last
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const nextStriker = nonStrikerId;
                    const nextNonStriker = strikerId;
                    setStrikerId(nextStriker);
                    setNonStrikerId(nextNonStriker);
                    setLive((prev) => {
                      if (!prev) return prev;
                      return {
                        ...prev,
                        innings: prev.innings.map((inn, i) =>
                          i === prev.innings.length - 1
                            ? { ...inn, strikerId: nextStriker, nonStrikerId: nextNonStriker }
                            : inn
                        ),
                      };
                    });
                  }}
                >
                  <ArrowLeftRight className="h-4 w-4" /> Swap strike
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setCommOpen(true)}>
                  <MessageSquare className="h-4 w-4" /> Commentary
                </Button>
                <Link to={`/matches/${matchId}`} className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                  View Scorecard
                </Link>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Wicket Modal */}
      <Modal open={wicketOpen} onClose={() => setWicketOpen(false)} title="Record Wicket">
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold">Dismissal type</label>
            <select value={wicketForm.type} onChange={(e) => setWicketForm({ ...wicketForm, type: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
              <option value="BOWLED">Bowled (bowler credited)</option>
              <option value="CAUGHT">Caught (bowler credited)</option>
              <option value="LBW">LBW (bowler credited)</option>
              <option value="STUMPED">Stumped (bowler credited)</option>
              <option value="RUN_OUT">Run out (uncredited)</option>
              <option value="HIT_WICKET">Hit wicket (bowler credited)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Dismissed batter (at crease)</label>
            <select value={wicketForm.dismissedPlayerId} onChange={(e) => setWicketForm({ ...wicketForm, dismissedPlayerId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
              {creaseBatters.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName}{String(p._id) === String(strikerId) ? ' (Striker)' : ' (Non-striker)'}
                </option>
              ))}
            </select>
          </div>
          {['CAUGHT', 'STUMPED', 'RUN_OUT'].includes(wicketForm.type) && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Fielder / Wicketkeeper</label>
              <select value={wicketForm.fielderId} onChange={(e) => setWicketForm({ ...wicketForm, fielderId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
                <option value="">Select fielder...</option>
                {bowlingOptions.map((p) => <option key={p._id} value={p._id}>{p.fullName}</option>)}
              </select>
              {wicketForm.type === 'RUN_OUT' && (
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={wicketForm.isDirectHit} onChange={(e) => setWicketForm({ ...wicketForm, isDirectHit: e.target.checked })} />
                  Direct-hit run-out
                </label>
              )}
            </div>
          )}
          {wicketForm.type === 'RUN_OUT' && (
            <div className="space-y-3 rounded-lg border border-[#FDE68A] bg-[#FEF3C7]/60 p-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#78350F]">
                  Runs completed before run-out (e.g. 1 if out running the 2nd)
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[0, 1, 2, 3, 4].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setWicketForm({ ...wicketForm, completedRuns: r })}
                      className={`tnum rounded-lg border py-1.5 text-sm font-bold cursor-pointer ${
                        Number(wicketForm.completedRuns) === r
                          ? 'bg-[#2A1742] text-white border-[#2A1742]'
                          : 'bg-white text-[#211B10] border-[#E5D8C6]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#78350F]">How were those runs scored?</label>
                <select
                  value={wicketForm.runType}
                  onChange={(e) => setWicketForm({ ...wicketForm, runType: e.target.value })}
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="bat">Off the bat (legal ball)</option>
                  <option value="bye">Bye (legal ball, not charged to bowler)</option>
                  <option value="legBye">Leg-bye (legal ball, not charged to bowler)</option>
                  <option value="wide">Wide + {wicketForm.completedRuns} run(s) taken</option>
                  <option value="noBall">No-ball + {wicketForm.completedRuns} batter run(s)</option>
                </select>
              </div>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Incoming batter (optional if all out)</label>
            <select value={wicketForm.incomingBatterId} onChange={(e) => setWicketForm({ ...wicketForm, incomingBatterId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
              <option value="">Select incoming batter...</option>
              {eligibleIncomingBatters.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName}{retiredHurtIds.has(String(p._id)) ? ' (Retired hurt — can return)' : ''}
                </option>
              ))}
            </select>
            {outBatterIds.size > 0 && (
              <p className="mt-1 text-[11px] text-[#44474E]">Players who are already OUT are excluded and cannot bat again.</p>
            )}
          </div>
          {wicketForm.incomingBatterId && ['RUN_OUT', 'CAUGHT'].includes(wicketForm.type) && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Who faces the next ball? (before end-of-over swap)</label>
              <select
                value={wicketForm.incomingBatterOnStrike}
                onChange={(e) => setWicketForm({ ...wicketForm, incomingBatterOnStrike: e.target.value })}
                className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-xs font-semibold"
              >
                <option value="auto">
                  Auto (cricket rule{wicketForm.type === 'CAUGHT' ? ' — new batter on strike' : ''})
                </option>
                <option value="yes">New incoming batter on strike</option>
                <option value="no">Surviving batter on strike</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setWicketOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                const cRuns = wicketForm.type === 'RUN_OUT' ? Number(wicketForm.completedRuns || 0) : 0;
                const rType = wicketForm.type === 'RUN_OUT' ? wicketForm.runType : 'bat';
                const payload = {
                  batterRuns: rType === 'bat' || rType === 'noBall' ? cRuns : 0,
                  isWide: rType === 'wide',
                  isNoBall: rType === 'noBall',
                  extras: {
                    wide: rType === 'wide' ? 1 + cRuns : 0,
                    noBall: rType === 'noBall' ? 1 : 0,
                    bye: rType === 'bye' ? cRuns : 0,
                    legBye: rType === 'legBye' ? cRuns : 0,
                    penalty: 0,
                  },
                  wicket: {
                    type: wicketForm.type,
                    dismissedPlayerId: wicketForm.dismissedPlayerId,
                    fielderId: wicketForm.fielderId || null,
                    isDirectHit: wicketForm.isDirectHit,
                    incomingBatterId: wicketForm.incomingBatterId || null,
                    incomingBatterOnStrike:
                      wicketForm.incomingBatterOnStrike === 'yes'
                        ? true
                        : wicketForm.incomingBatterOnStrike === 'no'
                          ? false
                          : null,
                  },
                };
                await recordBall(payload);
                setWicketOpen(false);
              }}
            >
              Confirm Wicket
            </Button>
          </div>
        </div>
      </Modal>

      {/* Extras Modal */}
      <Modal open={extrasOpen} onClose={() => setExtrasOpen(false)} title={`Record ${extrasForm.kind === 'legBye' ? 'Leg-bye' : extrasForm.kind === 'noBall' ? 'No-ball' : extrasForm.kind}`}>
        {(() => {
          const exRuns = Number(extrasForm.runs || 0);
          const batRunsOffNb = extrasForm.kind === 'noBall' ? Number(extrasForm.batterRuns || 0) : 0;
          const totalAdded = exRuns + batRunsOffNb;
          const runningRuns =
            extrasForm.kind === 'wide'
              ? Math.max(0, exRuns - 1)
              : extrasForm.kind === 'noBall'
                ? batRunsOffNb
                : exRuns;
          const willSwap = runningRuns % 2 === 1;
          return (
            <div className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {extrasForm.kind === 'wide'
                    ? 'Total wide runs (1 = normal wide, 2 = wide + 1 run taken, etc.)'
                    : extrasForm.kind === 'noBall'
                      ? 'No-ball penalty runs (usually 1)'
                      : `${extrasForm.kind === 'legBye' ? 'Leg-bye' : 'Bye'} runs taken`}
                </label>
                <input type="number" min={1} max={10} value={extrasForm.runs} onChange={(e) => setExtrasForm({ ...extrasForm, runs: Number(e.target.value) })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 tnum" />
              </div>
              {extrasForm.kind === 'noBall' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Batter runs off no-ball</label>
                  <input type="number" min={0} max={6} value={extrasForm.batterRuns} onChange={(e) => setExtrasForm({ ...extrasForm, batterRuns: Number(e.target.value) })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 tnum" />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFF2E1] p-3 text-xs text-[#44474E]">
                <span>
                  Total runs added: <strong className="tnum text-[#2A1742]">{totalAdded}</strong>
                </span>
                <span className={`rounded-full px-2 py-0.5 font-semibold ${willSwap ? 'bg-[#D1FAE5] text-[#064E3B]' : 'bg-[#FAECDB] text-[#44474E]'}`}>
                  Strike swap: {willSwap ? 'YES (auto)' : 'NO'}
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setExtrasOpen(false)}>Cancel</Button>
                <Button
                  onClick={async () => {
                    await recordBall({
                      batterRuns: extrasForm.kind === 'noBall' ? batRunsOffNb : 0,
                      isWide: extrasForm.kind === 'wide',
                      isNoBall: extrasForm.kind === 'noBall',
                      extras: {
                        wide: extrasForm.kind === 'wide' ? exRuns : 0,
                        noBall: extrasForm.kind === 'noBall' ? exRuns : 0,
                        bye: extrasForm.kind === 'bye' ? exRuns : 0,
                        legBye: extrasForm.kind === 'legBye' ? exRuns : 0,
                        penalty: 0,
                      },
                    });
                    setExtrasOpen(false);
                  }}
                >
                  Confirm Extra
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Overthrow Modal */}
      <Modal open={overthrowOpen} onClose={() => setOverthrowOpen(false)} title="Record Overthrow">
        {(() => {
          const orig = Math.max(0, Number(overthrowForm.originalRuns || 0));
          const ot = Math.max(1, Number(overthrowForm.overthrowRuns || 1));
          const rType = overthrowForm.runType;
          const penalty = rType === 'wide' || rType === 'noBall' ? 1 : 0;
          const runningRuns = orig + ot;
          const totalAdded = penalty + runningRuns;
          const willSwap = runningRuns % 2 === 1;
          const creditedToBatter = rType === 'bat' || rType === 'noBall';

          return (
            <div className="space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold">How were the initial runs scored?</label>
                <select
                  value={rType}
                  onChange={(e) => setOverthrowForm({ ...overthrowForm, runType: e.target.value })}
                  className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-sm font-semibold"
                >
                  <option value="bat">Off the bat (legal ball)</option>
                  <option value="bye">Bye (legal ball, not charged to bowler)</option>
                  <option value="legBye">Leg-bye (legal ball, not charged to bowler)</option>
                  <option value="wide">Wide (+1 penalty)</option>
                  <option value="noBall">No-ball (+1 penalty)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Initial runs run</label>
                  <input
                    type="number"
                    min={0}
                    max={4}
                    value={overthrowForm.originalRuns}
                    onChange={(e) => setOverthrowForm({ ...overthrowForm, originalRuns: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 tnum"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Overthrow runs</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={overthrowForm.overthrowRuns}
                    onChange={(e) => setOverthrowForm({ ...overthrowForm, overthrowRuns: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 tnum"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#FFF2E1] p-3 text-xs text-[#44474E] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Total on this ball: <strong className="tnum text-sm text-[#2A1742]">{totalAdded}</strong>
                    {penalty > 0 ? ` (${penalty} penalty + ${orig} run + ${ot} overthrow)` : ` (${orig} run + ${ot} overthrow)`}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${willSwap ? 'bg-[#D1FAE5] text-[#064E3B]' : 'bg-[#FAECDB] text-[#44474E]'}`}>
                    Strike swap: {willSwap ? 'YES (auto)' : 'NO'}
                  </span>
                </div>
                <p>
                  {creditedToBatter
                    ? `Batter & bowler both get +${orig + ot} runs (NOT flagged as a boundary 4/6).`
                    : `Recorded as ${rType === 'wide' ? 'wide' : rType === 'legBye' ? 'leg-bye' : 'bye'} extras — batter gets 0.`}
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setOverthrowOpen(false)}>Cancel</Button>
                <Button
                  disabled={busy}
                  onClick={async () => {
                    await recordBall({
                      batterRuns: creditedToBatter ? orig : 0,
                      overthrowRuns: ot,
                      isWide: rType === 'wide',
                      isNoBall: rType === 'noBall',
                      extras: {
                        wide: rType === 'wide' ? 1 + orig : 0,
                        noBall: rType === 'noBall' ? 1 : 0,
                        bye: rType === 'bye' ? orig : 0,
                        legBye: rType === 'legBye' ? orig : 0,
                        penalty: 0,
                      },
                    });
                    setOverthrowOpen(false);
                  }}
                >
                  Confirm {totalAdded} Runs
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Manual Commentary Modal */}
      <Modal open={commOpen} onClose={() => setCommOpen(false)} title="Add Commentary">
        <form onSubmit={submitCommentary} className="space-y-3">
          <textarea rows={3} required value={commText} onChange={(e) => setCommText(e.target.value)} placeholder="Add factual match note..." className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCommOpen(false)}>Cancel</Button>
            <Button type="submit">Post Note</Button>
          </div>
        </form>
      </Modal>

      {/* Retired Hurt Modal */}
      <Modal open={retiredOpen} onClose={() => setRetiredOpen(false)} title="Record Retired Hurt">
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-[#FEF3C7] p-2.5 text-xs text-[#78350F]">
            Retired hurt does <strong>not</strong> count as a wicket or legal delivery. This batter may return to bat again later.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold">Batter retiring hurt</label>
            <select value={retiredForm.batterPlayerId} onChange={(e) => setRetiredForm({ ...retiredForm, batterPlayerId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
              {creaseBatters.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName}{String(p._id) === String(strikerId) ? ' (Striker)' : ' (Non-striker)'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Incoming batter *</label>
            <select value={retiredForm.incomingBatterId} onChange={(e) => setRetiredForm({ ...retiredForm, incomingBatterId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2">
              <option value="">Select incoming batter...</option>
              {eligibleIncomingBatters.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName}{retiredHurtIds.has(String(p._id)) ? ' (Retired hurt — can return)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Note / reason (optional)</label>
            <input value={retiredForm.reason} onChange={(e) => setRetiredForm({ ...retiredForm, reason: e.target.value })} placeholder="e.g. Cramps / injury" className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRetiredOpen(false)}>Cancel</Button>
            <Button
              disabled={!retiredForm.batterPlayerId || !retiredForm.incomingBatterId}
              onClick={async () => {
                await recordBall({
                  batterRuns: 0,
                  retiredHurt: {
                    batterPlayerId: retiredForm.batterPlayerId,
                    incomingBatterId: retiredForm.incomingBatterId,
                    reason: retiredForm.reason || undefined,
                  },
                });
                setRetiredOpen(false);
              }}
            >
              Confirm Retired Hurt
            </Button>
          </div>
        </div>
      </Modal>

      {/* End-of-Over Bowler Change Modal */}
      <Modal
        open={nextBowlerOpen}
        onClose={() => setNextBowlerOpen(false)}
        title={`Over ${overSummary.completedOver} Complete — Select Next Bowler`}
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] p-3 text-[#064E3B] space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wide">Strike swapped automatically</div>
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <span><strong>Striker:</strong> {players?.[overSummary.nextStrikerId]?.fullName || players?.[strikerId]?.fullName || 'Batter'} *</span>
              <span><strong>Non-striker:</strong> {players?.[overSummary.nextNonStrikerId]?.fullName || players?.[nonStrikerId]?.fullName || 'Batter'}</span>
            </div>
          </div>

          <div>
            <label htmlFor="next-bowler-select" className="mb-1 block text-xs font-semibold text-[#211B10]">
              Next bowler for Over {overSummary.completedOver + 1} *
            </label>
            <select
              id="next-bowler-select"
              value={selectedNextBowlerId}
              onChange={(e) => setSelectedNextBowlerId(e.target.value)}
              className="w-full rounded-lg border border-[#E5D8C6] bg-white px-3 py-2.5 text-sm font-semibold"
            >
              <option value="">Choose bowler...</option>
              {bowlingOptions
                .filter((p) => bowlingOptions.length <= 1 || String(p._id) !== String(overSummary.prevBowlerId))
                .map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName}{p.playingRole ? ` (${p.playingRole.replace(/_/g, ' ')})` : ''}
                  </option>
                ))}
            </select>
            {bowlingOptions.length > 1 && overSummary.prevBowlerId && (
              <p className="mt-1 text-xs text-[#44474E]">
                {players?.[overSummary.prevBowlerId]?.fullName || 'Previous bowler'} cannot bowl two consecutive overs.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                setNextBowlerOpen(false);
                await undoLast();
              }}
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo last ball
            </Button>
            <Button
              disabled={!selectedNextBowlerId}
              onClick={() => {
                setBowlerId(selectedNextBowlerId);
                setNextBowlerOpen(false);
                setToast(`New bowler: ${players?.[selectedNextBowlerId]?.fullName || 'Selected'}. Ready for Over ${overSummary.completedOver + 1}.`);
              }}
            >
              Confirm Bowler &amp; Continue
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
