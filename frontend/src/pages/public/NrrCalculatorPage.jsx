import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Calculator, RotateCcw, Plus } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { PointsTable } from '../../components/tables/PointsTable.jsx';
import { ErrorBanner } from '../../components/common/UIStates.jsx';

function ballsToOv(balls) {
  const b = Math.max(0, Math.floor(Number(balls) || 0));
  return `${Math.floor(b / 6)}.${b % 6}`;
}

function fmtNrr(v) {
  const n = Number(v || 0);
  return n > 0 ? `+${n.toFixed(3)}` : n.toFixed(3);
}

const DEFAULT_MANUAL = {
  existingRunsScored: 0,
  existingBallsFaced: 0,
  existingRunsConceded: 0,
  existingBallsBowled: 0,
  quotaOvers: 20,
  teamRunsScored: 165,
  teamBallsFaced: 120,
  teamAllOut: false,
  opponentRunsScored: 150,
  opponentBallsFaced: 120,
  opponentAllOut: false,
  outcome: 'AUTO',
};

export function NrrCalculatorPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('tournament') ? 'tournament' : 'manual');
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState(params.get('tournament') || '');
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState(params.get('team') || '');
  const [opponentTeamId, setOpponentTeamId] = useState('');
  const [form, setForm] = useState(DEFAULT_MANUAL);
  const [result, setResult] = useState(null);
  const [comparisons, setComparisons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/tournaments').then((res) => setTournaments(res.data.data.tournaments || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedTournament) {
      setTeams([]);
      return;
    }
    api
      .get(`/tournaments/${selectedTournament}/net-run-rate`)
      .then((res) => {
        const d = res.data.data;
        setTeams(d.teams || []);
        setForm((f) => ({
          ...f,
          quotaOvers: d.oversPerInnings || 20,
          teamBallsFaced: (d.oversPerInnings || 20) * 6,
          opponentBallsFaced: (d.oversPerInnings || 20) * 6,
        }));
      })
      .catch(() => setTeams([]));
  }, [selectedTournament]);

  const currentTeamRow = teams.find((t) => String(t.teamId) === String(selectedTeamId));

  const onCalculate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = {
        ...form,
        ...(mode === 'tournament' && selectedTournament && selectedTeamId
          ? {
              tournamentId: tournaments.find((t) => t.slug === selectedTournament || t._id === selectedTournament)?._id || selectedTournament,
              teamId: selectedTeamId,
              opponentTeamId: opponentTeamId || null,
            }
          : {}),
      };
      const res = await api.post('/net-run-rate/calculate', payload);
      setResult(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const onCompare = () => {
    if (!result) return;
    const c = result.calculation;
    setComparisons((prev) => [
      ...prev,
      {
        id: Date.now(),
        label: `Scenario ${prev.length + 1}`,
        match: `${c.matchContribution.teamRunsScored} (${ballsToOv(c.matchContribution.teamBallsUsedForNrr)}) vs ${c.matchContribution.opponentRunsScored} (${ballsToOv(c.matchContribution.opponentBallsUsedForNrr)})`,
        afterNrr: c.after.nrr,
        change: c.nrrChange,
        pos: result.simulation?.teamSummary?.projectedPosition ?? '-',
      },
    ]);
  };

  const onReset = () => {
    setForm(DEFAULT_MANUAL);
    setResult(null);
    setComparisons([]);
    setError('');
  };

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[#0F2544]">Net Run Rate Calculator</h1>
            <p className="text-sm text-[#44474E]">
              Simulation tool only — never changes official tournament standings or match scorecards.
            </p>
          </div>
          <div className="flex gap-2">
            {['tournament', 'manual'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setResult(null);
                }}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold capitalize cursor-pointer ${mode === m ? 'bg-[#0F2544] text-white' : 'border border-[#C4C6CF] bg-white text-[#44474E]'}`}
              >
                {m === 'tournament' ? 'Tournament mode' : 'Manual scenario'}
              </button>
            ))}
          </div>
        </div>

        <ErrorBanner message={error} />

        <form onSubmit={onCalculate} className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-5">
          {mode === 'tournament' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tournament</label>
                  <select value={selectedTournament} onChange={(e) => { setSelectedTournament(e.target.value); setSelectedTeamId(''); setOpponentTeamId(''); }} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                    <option value="">Select tournament...</option>
                    {tournaments.map((t) => <option key={t._id} value={t.slug}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Team</label>
                  <select value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                    <option value="">Select team...</option>
                    {teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.teamName} (#{t.position}, {t.points} pts)</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Opponent (optional)</label>
                  <select value={opponentTeamId} onChange={(e) => setOpponentTeamId(e.target.value)} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm">
                    <option value="">No specific opponent</option>
                    {teams.filter((t) => String(t.teamId) !== String(selectedTeamId)).map((t) => <option key={t.teamId} value={t.teamId}>{t.teamName}</option>)}
                  </select>
                </div>
              </div>

              {currentTeamRow && (
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#F5F3F6] p-3.5 text-xs sm:grid-cols-5 tnum">
                  <div><span className="text-[#44474E]">Current Pos:</span> <strong className="text-[#0F2544]">#{currentTeamRow.position}</strong></div>
                  <div><span className="text-[#44474E]">Points:</span> <strong className="text-[#0F2544]">{currentTeamRow.points}</strong></div>
                  <div><span className="text-[#44474E]">NRR:</span> <strong className="text-[#0F2544]">{fmtNrr(currentTeamRow.nrr)}</strong></div>
                  <div><span className="text-[#44474E]">For:</span> <strong>{currentTeamRow.runsScored}/{currentTeamRow.oversFacedForNrr}</strong></div>
                  <div><span className="text-[#44474E]">Against:</span> <strong>{currentTeamRow.runsConceded}/{currentTeamRow.oversBowledForNrr}</strong></div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Existing Runs For</label>
                <input type="number" min={0} value={form.existingRunsScored} onChange={(e) => setForm({ ...form, existingRunsScored: Number(e.target.value) })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Existing Balls Faced ({ballsToOv(form.existingBallsFaced)} ov)</label>
                <input type="number" min={0} value={form.existingBallsFaced} onChange={(e) => setForm({ ...form, existingBallsFaced: Number(e.target.value) })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Existing Runs Against</label>
                <input type="number" min={0} value={form.existingRunsConceded} onChange={(e) => setForm({ ...form, existingRunsConceded: Number(e.target.value) })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Existing Balls Bowled ({ballsToOv(form.existingBallsBowled)} ov)</label>
                <input type="number" min={0} value={form.existingBallsBowled} onChange={(e) => setForm({ ...form, existingBallsBowled: Number(e.target.value) })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-[#E3E2E5] pt-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Innings Quota (overs)</label>
              <input type="number" min={1} max={100} value={form.quotaOvers} onChange={(e) => setForm({ ...form, quotaOvers: Number(e.target.value) })} className="w-full rounded-lg border border-[#C4C6CF] px-3 py-2 text-sm tnum" />
            </div>
            <div className="rounded-lg bg-[#F5F3F6] p-3 space-y-2">
              <div className="text-xs font-semibold text-[#0F2544]">Team Hypothetical Innings</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#44474E]">Runs</label>
                  <input type="number" min={0} value={form.teamRunsScored} onChange={(e) => setForm({ ...form, teamRunsScored: Number(e.target.value) })} className="w-full rounded border border-[#C4C6CF] bg-white px-2 py-1.5 text-sm tnum" />
                </div>
                <div>
                  <label className="text-[11px] text-[#44474E]">Legal balls ({ballsToOv(form.teamBallsFaced)} ov)</label>
                  <input type="number" min={0} value={form.teamBallsFaced} onChange={(e) => setForm({ ...form, teamBallsFaced: Number(e.target.value) })} className="w-full rounded border border-[#C4C6CF] bg-white px-2 py-1.5 text-sm tnum" />
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[#44474E]">
                <input type="checkbox" checked={form.teamAllOut} onChange={(e) => setForm({ ...form, teamAllOut: e.target.checked })} />
                Team bowled ALL OUT (uses full quota)
              </label>
            </div>
            <div className="rounded-lg bg-[#F5F3F6] p-3 space-y-2">
              <div className="text-xs font-semibold text-[#0F2544]">Opponent Hypothetical Innings</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#44474E]">Runs</label>
                  <input type="number" min={0} value={form.opponentRunsScored} onChange={(e) => setForm({ ...form, opponentRunsScored: Number(e.target.value) })} className="w-full rounded border border-[#C4C6CF] bg-white px-2 py-1.5 text-sm tnum" />
                </div>
                <div>
                  <label className="text-[11px] text-[#44474E]">Legal balls ({ballsToOv(form.opponentBallsFaced)} ov)</label>
                  <input type="number" min={0} value={form.opponentBallsFaced} onChange={(e) => setForm({ ...form, opponentBallsFaced: Number(e.target.value) })} className="w-full rounded border border-[#C4C6CF] bg-white px-2 py-1.5 text-sm tnum" />
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[#44474E]">
                <input type="checkbox" checked={form.opponentAllOut} onChange={(e) => setForm({ ...form, opponentAllOut: e.target.checked })} />
                Opponent bowled ALL OUT (uses full quota)
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={loading}>
              <Calculator className="h-4 w-4" /> Calculate
            </Button>
            {result && (
              <Button type="button" variant="secondary" onClick={onCompare}>
                <Plus className="h-4 w-4" /> Compare Scenario
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={onReset}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
            {selectedTournament && (
              <Link
                to={`/tournaments/${selectedTournament}/nrr-prediction${selectedTeamId ? `?team=${selectedTeamId}` : ''}`}
                className="ml-auto inline-flex items-center rounded-lg bg-[#076C50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#05523D]"
              >
                Open Full Prediction Engine →
              </Link>
            )}
          </div>
        </form>

        {result && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                <div className="text-xs font-semibold text-[#44474E]">Existing NRR</div>
                <div className="tnum mt-1 text-2xl font-bold text-[#0F2544]">{fmtNrr(result.calculation.before.nrr)}</div>
              </div>
              <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-4">
                <div className="text-xs font-semibold text-[#78350F]">Simulated NRR</div>
                <div className="tnum mt-1 text-2xl font-bold text-[#78350F]">{fmtNrr(result.calculation.after.nrr)}</div>
              </div>
              <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                <div className="text-xs font-semibold text-[#44474E]">NRR Change</div>
                <div className={`tnum mt-1 text-2xl font-bold ${result.calculation.nrrChange >= 0 ? 'text-[#076C50]' : 'text-[#BE123C]'}`}>
                  {fmtNrr(result.calculation.nrrChange)}
                </div>
              </div>
              <div className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                <div className="text-xs font-semibold text-[#44474E]">Position</div>
                <div className="tnum mt-1 text-2xl font-bold text-[#0F2544]">
                  {result.simulation
                    ? `#${result.simulation.teamSummary.currentPosition} → #${result.simulation.teamSummary.projectedPosition}`
                    : 'Manual'}
                </div>
              </div>
            </div>

            {result.simulation && (
              <PointsTable
                rows={result.simulation.projectedTable}
                tournamentSlug={selectedTournament}
                tieBreakRules={result.simulation.tieBreakRules}
                isSimulation
              />
            )}
          </div>
        )}

        {comparisons.length > 0 && (
          <section className="overflow-x-auto rounded-xl border border-[#C4C6CF] bg-white">
            <div className="border-b border-[#E3E2E5] bg-[#F5F3F6] px-4 py-2.5 text-sm font-semibold text-[#0F2544]">
              Saved Scenario Comparison (Simulation)
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E2E5] text-xs font-semibold text-[#44474E]">
                <tr>
                  <th className="px-4 py-2.5">Scenario</th>
                  <th className="px-4 py-2.5">Match Score</th>
                  <th className="px-3 py-2.5 text-right">Simulated NRR</th>
                  <th className="px-3 py-2.5 text-right">Change</th>
                  <th className="px-4 py-2.5 text-right">Projected Pos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E2E5] tnum">
                {comparisons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2 font-semibold">{c.label}</td>
                    <td className="px-4 py-2 text-[#44474E]">{c.match}</td>
                    <td className="px-3 py-2 text-right font-bold">{fmtNrr(c.afterNrr)}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${c.change >= 0 ? 'text-[#076C50]' : 'text-[#BE123C]'}`}>{fmtNrr(c.change)}</td>
                    <td className="px-4 py-2 text-right font-semibold">{c.pos === '-' ? '-' : `#${c.pos}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </PublicLayout>
  );
}
