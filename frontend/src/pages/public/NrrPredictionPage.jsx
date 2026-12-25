import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, TrendingUp, CheckCircle2, XCircle, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { getSocket } from '../../services/socket.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { PointsTable } from '../../components/tables/PointsTable.jsx';
import { LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

function fmtNrr(v) {
  const n = Number(v || 0);
  return n > 0 ? `+${n.toFixed(3)}` : n.toFixed(3);
}

function NrrCurveChart({ series = [], mode = 'CHASE' }) {
  if (!series.length) return null;
  const values = series.map((p) => p.projectedNrr);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.1, maxVal - minVal);
  const W = 520;
  const H = 160;
  const pad = 20;

  const pts = series
    .map((p, i) => {
      const x = pad + (i / Math.max(1, series.length - 1)) * (W - pad * 2);
      const y = H - pad - ((p.projectedNrr - minVal) / span) * (H - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#0F2544]">
        <span>{mode === 'CHASE' ? 'Chase duration vs Projected NRR' : 'Opponent score vs Projected NRR'}</span>
        <span className="tnum text-[#44474E]">Range: {fmtNrr(minVal)} to {fmtNrr(maxVal)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" role="img" aria-label="Projected NRR chart">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#C4C6CF" strokeWidth="1" />
        <polyline fill="none" stroke="#0F2544" strokeWidth="2.5" points={pts} />
        {series.map((p, i) => {
          const x = pad + (i / Math.max(1, series.length - 1)) * (W - pad * 2);
          const y = H - pad - ((p.projectedNrr - minVal) / span) * (H - pad * 2);
          return <circle key={i} cx={x} cy={y} r="3.5" fill={p.qualifies ? '#076C50' : '#BE123C'} />;
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-[#44474E]">
        <span>{mode === 'CHASE' ? `${series[0].overs} ov` : `${series[0].opponentScore} runs`}</span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#076C50]" /> Qualifies</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#BE123C]" /> Below goal</span>
        </span>
        <span>{mode === 'CHASE' ? `${series[series.length - 1].overs} ov` : `${series[series.length - 1].opponentScore} runs`}</span>
      </div>
    </div>
  );
}

export function NrrPredictionPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const [tab, setTab] = useState('chase');
  const [tournamentData, setTournamentData] = useState(null);
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState('');
  const [teamId, setTeamId] = useState(params.get('team') || '');
  const [opponentTeamId, setOpponentTeamId] = useState('');
  const [goalType, setGoalType] = useState('OVERTAKE_NEXT');
  const [targetPosition, setTargetPosition] = useState(1);
  const [targetTeamId, setTargetTeamId] = useState('');
  const [oversQuota, setOversQuota] = useState(20);
  // Chase inputs
  const [targetRuns, setTargetRuns] = useState(160);
  const [currentRuns, setCurrentRuns] = useState(0);
  const [currentLegalBalls, setCurrentLegalBalls] = useState(0);
  const [oppAllOut, setOppAllOut] = useState(false);
  // Batting first inputs
  const [firstInningsScore, setFirstInningsScore] = useState(175);
  const [teamAllOut, setTeamAllOut] = useState(false);

  const [prediction, setPrediction] = useState(null);
  const [showExplain, setShowExplain] = useState(false);
  const [isLiveScenario, setIsLiveScenario] = useState(false);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState('');

  const loadTournament = useCallback(async () => {
    setLoading(true);
    try {
      const [nrrRes, tRes] = await Promise.all([
        api.get(`/tournaments/${slug}/net-run-rate`),
        api.get(`/tournaments/${slug}`),
      ]);
      const nd = nrrRes.data.data;
      setTournamentData(nd);
      setOversQuota(nd.oversPerInnings || 20);
      setMatches(tRes.data.data.matches || []);
      if (!teamId && nd.teams?.[0]) {
        setTeamId(nd.teams[0].teamId);
      }
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadTournament();
  }, [loadTournament]);

  const loadLiveMatchScenario = useCallback(async (mId) => {
    if (!mId) {
      setIsLiveScenario(false);
      return;
    }
    try {
      const res = await api.get(`/matches/${mId}/nrr-prediction`);
      const d = res.data.data;
      if (d.liveChasePrediction) {
        setIsLiveScenario(true);
        setTab('chase');
        setTargetRuns(d.liveChasePrediction.inputs.targetRuns);
        setCurrentRuns(d.liveChasePrediction.inputs.currentRuns);
        setCurrentLegalBalls(d.liveChasePrediction.inputs.currentLegalBalls);
        setOversQuota(d.liveChasePrediction.inputs.oversQuota);
        setPrediction(d.liveChasePrediction);
      } else {
        setIsLiveScenario(false);
      }
    } catch {
      setIsLiveScenario(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedMatchId) return;
    loadLiveMatchScenario(selectedMatchId);
    const socket = getSocket();
    socket.emit('join:match', selectedMatchId);
    const refresh = () => loadLiveMatchScenario(selectedMatchId);
    socket.on('score:updated', refresh);
    return () => {
      socket.emit('leave:match', selectedMatchId);
      socket.off('score:updated', refresh);
    };
  }, [selectedMatchId, loadLiveMatchScenario]);

  const runPrediction = async (e) => {
    e.preventDefault();
    if (!teamId) return;
    setCalculating(true);
    setError('');
    setIsLiveScenario(false);
    try {
      const endpoint = tab === 'chase'
        ? `/tournaments/${slug}/nrr-prediction/chase`
        : `/tournaments/${slug}/nrr-prediction/batting-first`;
      const payload =
        tab === 'chase'
          ? {
              teamId,
              opponentTeamId: opponentTeamId || null,
              targetRuns: Number(targetRuns),
              oversQuota: Number(oversQuota),
              currentRuns: Number(currentRuns),
              currentLegalBalls: Number(currentLegalBalls),
              opponentFirstInningsAllOut: oppAllOut,
              goalType,
              targetPosition: Number(targetPosition),
              targetTeamId: targetTeamId || null,
            }
          : {
              teamId,
              opponentTeamId: opponentTeamId || null,
              oversQuota: Number(oversQuota),
              firstInningsScore: Number(firstInningsScore),
              teamAllOut,
              opponentAllOut: oppAllOut,
              goalType,
              targetPosition: Number(targetPosition),
              targetTeamId: targetTeamId || null,
            };
      const res = await api.post(endpoint, payload);
      setPrediction(res.data.data.prediction);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCalculating(false);
    }
  };

  if (loading) return <PublicLayout><LoadingSkeleton rows={4} /></PublicLayout>;
  if (!tournamentData) return <PublicLayout><ErrorBanner message={error || 'Tournament not found'} /></PublicLayout>;

  const teams = tournamentData.teams || [];
  const liveMatches = matches.filter((m) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');

  return (
    <PublicLayout>
      <div className="space-y-6">
        <Link to={`/tournaments/${slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2544] hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to {tournamentData.tournamentName}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[#0F2544]">NRR Prediction Engine</h1>
            <p className="text-sm text-[#44474E]">
              Mathematical scenario calculator for {tournamentData.tournamentName}.{' '}
              <strong className="text-[#78350F]">Simulated scenarios — never official standings.</strong>
            </p>
          </div>
          {isLiveScenario && (
            <span className="rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#78350F]">
              Live scenario — not an official result
            </span>
          )}
        </div>

        <ErrorBanner message={error} />

        {/* Live Match Selector */}
        {liveMatches.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#BFDBFE] bg-[#DBEAFE] px-4 py-3 text-sm text-[#1E3A8A]">
            <span className="font-semibold">Auto-load live match scenario:</span>
            <select
              value={selectedMatchId}
              onChange={(e) => setSelectedMatchId(e.target.value)}
              className="rounded-lg border border-[#93C5FD] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2544]"
            >
              <option value="">Choose live match...</option>
              {liveMatches.map((m) => (
                <option key={m._id} value={m._id}>{m.teamAId?.name} vs {m.teamBId?.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="flex gap-2 border-b border-[#C4C6CF] pb-2">
          <button
            type="button"
            onClick={() => { setTab('chase'); setPrediction(null); }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${tab === 'chase' ? 'bg-[#0F2544] text-white' : 'text-[#44474E] hover:bg-[#EFEDF0]'}`}
          >
            Chasing a target
          </button>
          <button
            type="button"
            onClick={() => { setTab('batting-first'); setPrediction(null); }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${tab === 'batting-first' ? 'bg-[#0F2544] text-white' : 'text-[#44474E] hover:bg-[#EFEDF0]'}`}
          >
            Batting first
          </button>
        </div>

        <form onSubmit={runPrediction} className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Team *</label>
              <select required value={teamId} onChange={(e) => setTeamId(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                {teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.teamName} (#{t.position}, {t.points} pts)</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Opponent (optional)</label>
              <select value={opponentTeamId} onChange={(e) => setOpponentTeamId(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                <option value="">Any / not specified</option>
                {teams.filter((t) => String(t.teamId) !== String(teamId)).map((t) => <option key={t.teamId} value={t.teamId}>{t.teamName}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Prediction goal</label>
              <select value={goalType} onChange={(e) => setGoalType(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                <option value="IMPROVE_NRR">Improve NRR</option>
                <option value="OVERTAKE_NEXT">Overtake next team</option>
                <option value="REACH_POSITION">Reach target position</option>
                <option value="OVERTAKE_TEAM">Overtake specific team</option>
              </select>
            </div>
            {goalType === 'REACH_POSITION' && (
              <div>
                <label className="mb-1 block text-xs font-semibold">Target position</label>
                <select value={targetPosition} onChange={(e) => setTargetPosition(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                  <option value={1}>#1 (First place)</option>
                  <option value={2}>Top 2</option>
                  <option value={3}>Top 3</option>
                  <option value={4}>Top 4</option>
                </select>
              </div>
            )}
            {goalType === 'OVERTAKE_TEAM' && (
              <div>
                <label className="mb-1 block text-xs font-semibold">Team to overtake</label>
                <select value={targetTeamId} onChange={(e) => setTargetTeamId(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                  <option value="">Select team...</option>
                  {teams.filter((t) => String(t.teamId) !== String(teamId)).map((t) => <option key={t.teamId} value={t.teamId}>{t.teamName} (#{t.position})</option>)}
                </select>
              </div>
            )}
          </div>

          {tab === 'chase' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Target runs *</label>
                <input type="number" min={1} required value={targetRuns} onChange={(e) => setTargetRuns(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Overs quota</label>
                <input type="number" min={1} max={100} required value={oversQuota} onChange={(e) => setOversQuota(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Current runs</label>
                <input type="number" min={0} value={currentRuns} onChange={(e) => setCurrentRuns(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Current legal balls</label>
                <input type="number" min={0} value={currentLegalBalls} onChange={(e) => setCurrentLegalBalls(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <label className="col-span-2 flex items-center gap-2 text-xs text-[#44474E]">
                <input type="checkbox" checked={oppAllOut} onChange={(e) => setOppAllOut(e.target.checked)} />
                Opponent was ALL OUT in 1st innings (full quota applied)
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Overs quota</label>
                <input type="number" min={1} max={100} required value={oversQuota} onChange={(e) => setOversQuota(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">1st innings score *</label>
                <input type="number" min={1} required value={firstInningsScore} onChange={(e) => setFirstInningsScore(Number(e.target.value))} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div className="flex flex-col justify-center gap-1 text-xs text-[#44474E]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={teamAllOut} onChange={(e) => setTeamAllOut(e.target.checked)} />
                  Team bowled ALL OUT
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={oppAllOut} onChange={(e) => setOppAllOut(e.target.checked)} />
                  Opponent bowled ALL OUT
                </label>
              </div>
            </div>
          )}

          <Button type="submit" loading={calculating} variant="emerald">
            <TrendingUp className="h-4 w-4" /> Calculate Prediction
          </Button>
        </form>

        {prediction && (
          <div className="space-y-5">
            <div className={`flex items-start gap-3 rounded-xl border p-4 ${prediction.achievable ? 'border-[#A7F3D0] bg-[#D1FAE5] text-[#064E3B]' : 'border-[#FECDD3] bg-[#FFE4E6] text-[#881337]'}`}>
              {prediction.achievable ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0" />}
              <div className="text-sm">
                <strong className="block">{prediction.achievable ? 'Goal is mathematically achievable' : 'Goal cannot be achieved under this scenario'}</strong>
                <p className="mt-0.5">{prediction.explanation}</p>
              </div>
            </div>

            {prediction.bestSimulation && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">
                    {prediction.mode === 'CHASE' ? 'Runs needed / RRR' : '1st innings total'}
                  </div>
                  <div className="tnum mt-1 text-xl font-bold text-[#0F2544]">
                    {prediction.mode === 'CHASE'
                      ? `${prediction.inputs.runsNeeded} (${prediction.inputs.requiredRunRate.toFixed(2)})`
                      : prediction.inputs.firstInningsScore}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">
                    {prediction.mode === 'CHASE' ? 'Max qualifying chase' : 'Max opponent score'}
                  </div>
                  <div className="tnum mt-1 text-xl font-bold text-[#076C50]">
                    {prediction.mode === 'CHASE'
                      ? prediction.latestQualifyingChase ? `${prediction.latestQualifyingChase.overs} ov` : 'None'
                      : prediction.maxOpponentScoreQualifying ? `≤ ${prediction.maxOpponentScoreQualifying.opponentScore}` : 'None'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">Projected NRR</div>
                  <div className="tnum mt-1 text-xl font-bold text-[#0F2544]">
                    {fmtNrr(prediction.bestSimulation.teamSummary.projectedNrr)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">Projected Position</div>
                  <div className="tnum mt-1 text-xl font-bold text-[#0F2544]">
                    #{prediction.bestSimulation.teamSummary.currentPosition} → #{prediction.bestSimulation.teamSummary.projectedPosition}
                  </div>
                </div>
              </div>
            )}

            <NrrCurveChart series={prediction.chartSeries} mode={prediction.mode} />

            {prediction.scenarios?.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-[#C4C6CF] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E3E2E5] bg-[#F5F3F6] text-xs font-semibold text-[#44474E]">
                    <tr>
                      <th className="px-4 py-2.5">Scenario</th>
                      <th className="px-4 py-2.5 text-right">{prediction.mode === 'CHASE' ? 'Chase duration' : 'Opp score (margin)'}</th>
                      <th className="px-3 py-2.5 text-right">Projected NRR</th>
                      <th className="px-4 py-2.5 text-right">Projected position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E2E5] tnum">
                    {prediction.scenarios.map((s, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 font-semibold text-[#0F2544]">{s.label}</td>
                        <td className="px-4 py-2.5 text-right">
                          {prediction.mode === 'CHASE'
                            ? `${s.overs} ov (${s.ballsFaced}b)`
                            : `${s.opponentScore} (win by ${s.winMarginRuns})`}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">{fmtNrr(s.projectedNrr)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold">#{s.projectedPosition}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {prediction.bestSimulation && (
              <PointsTable
                rows={prediction.bestSimulation.projectedTable}
                tournamentSlug={slug}
                tieBreakRules={prediction.tieBreakRules}
                isSimulation
              />
            )}

            {/* Explainability */}
            <div className="rounded-xl border border-[#C4C6CF] bg-[#F5F3F6]">
              <button
                type="button"
                onClick={() => setShowExplain((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#0F2544] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5"><Info className="h-4 w-4" /> How was this calculated?</span>
                {showExplain ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showExplain && (
                <div className="border-t border-[#E3E2E5] px-4 py-3 text-xs text-[#44474E] space-y-1.5">
                  <p><strong>Formula:</strong> NRR = (Aggregate Runs Scored ÷ Aggregate Overs Faced) − (Aggregate Runs Conceded ÷ Aggregate Overs Bowled).</p>
                  <p><strong>Legal balls search:</strong> Searches every integer legal ball outcome (never decimal overs) and rebuilds the complete points table for both teams.</p>
                  <p><strong>Tie-break rules applied:</strong> {prediction.tieBreakRules?.join(' → ')} using full-precision NRR.</p>
                  <p><strong>Note:</strong> This is a mathematical scenario calculator — not a probabilistic win prediction or guaranteed match outcome. Official standings are never modified.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
