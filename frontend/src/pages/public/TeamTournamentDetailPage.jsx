import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calculator, TrendingUp } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

function formatNrr(val) {
  const n = Number(val || 0);
  return n > 0 ? `+${n.toFixed(3)}` : n.toFixed(3);
}

export function TeamTournamentDetailPage() {
  const { slug, teamId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get(`/tournaments/${slug}/teams/${teamId}`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [slug, teamId]);

  if (loading) return <PublicLayout><LoadingSkeleton rows={4} /></PublicLayout>;
  if (error || !data) return <PublicLayout><ErrorBanner message={error || 'Team tournament detail not found'} /></PublicLayout>;

  const { tournament, team, standing, matches } = data;

  return (
    <PublicLayout>
      <div className="space-y-6">
        <Link to={`/tournaments/${tournament.slug}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2A1742] hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to {tournament.name}
        </Link>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5D8C6] bg-[#2A1742] p-6 text-white">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white border border-white/25"
              style={{ backgroundColor: team.primaryColor || '#006C4A' }}
            >
              {team.shortName}
            </div>
            <div>
              <p className="text-xs text-[#FDE68A]">{tournament.name} · {tournament.format}</p>
              <h1 className="text-3xl">{team.name}</h1>
              {standing && (
                <p className="tnum mt-1 text-sm text-[#9CF1CD] font-semibold">
                  Position #{standing.position} · {standing.points} pts · NRR {formatNrr(standing.nrr)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/nrr-calculator?tournament=${tournament.slug}&team=${teamId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25"
            >
              <Calculator className="h-4 w-4" />
              NRR Calculator
            </Link>
            <Link
              to={`/tournaments/${tournament.slug}/nrr-prediction?team=${teamId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#006C4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#05523D]"
            >
              <TrendingUp className="h-4 w-4" />
              Predict Scenarios
            </Link>
          </div>
        </section>

        {standing && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {[
                { label: 'Position', value: `#${standing.position}` },
                { label: 'Points', value: standing.points },
                { label: 'Played', value: standing.played },
                { label: 'Won / Lost', value: `${standing.won} / ${standing.lost}` },
                { label: 'Tied / NR', value: `${standing.tied} / ${standing.noResult}` },
                { label: 'NRR', value: formatNrr(standing.nrr) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-[#E5D8C6] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">{stat.label}</div>
                  <div className="tnum mt-1 text-2xl font-bold text-[#2A1742]">{stat.value}</div>
                </div>
              ))}
            </div>

            <section className="rounded-xl border border-[#E5D8C6] bg-white p-5 space-y-4">
              <h2 className="text-xl text-[#2A1742]">Net Run Rate Breakdown</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg bg-[#FFF2E1] p-4 space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#44474E]">Batting (For)</div>
                  <div className="tnum text-xl font-bold text-[#2A1742]">
                    {standing.runsScored} runs in {standing.oversFacedForNrr} ov
                  </div>
                  <div className="tnum text-xs text-[#44474E]">
                    {standing.ballsFacedForNrr} integer legal balls · Run rate for: <strong>{Number(standing.runRateFor || 0).toFixed(3)}</strong>
                  </div>
                </div>
                <div className="rounded-lg bg-[#FFF2E1] p-4 space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#44474E]">Bowling (Against)</div>
                  <div className="tnum text-xl font-bold text-[#2A1742]">
                    {standing.runsConceded} runs in {standing.oversBowledForNrr} ov
                  </div>
                  <div className="tnum text-xs text-[#44474E]">
                    {standing.ballsBowledForNrr} integer legal balls · Run rate against: <strong>{Number(standing.runRateAgainst || 0).toFixed(3)}</strong>
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#44474E]">
                <strong>Formula:</strong> NRR = (Aggregate Runs Scored ÷ Aggregate Overs Faced) − (Aggregate Runs Conceded ÷ Aggregate Overs Bowled). Full-precision values are used for official ranking; all-out innings count the full allotted/revised quota of overs and super overs are excluded.
              </p>
            </section>
          </>
        )}

        <section className="space-y-3">
          <h2 className="text-xl text-[#2A1742]">Match-by-match results</h2>
          {matches.length === 0 ? (
            <EmptyState title="No matches recorded yet" description="Fixtures and completed results for this team will appear here." />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {matches.map((m) => <MatchCard key={m._id} match={m} />)}
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
