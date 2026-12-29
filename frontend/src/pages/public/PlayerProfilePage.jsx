import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { initials } from '../../utils/format.js';

export function PlayerProfilePage() {
  const { playerId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/players/${playerId}`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [playerId]);

  if (loading) return <PublicLayout><LoadingSkeleton rows={3} /></PublicLayout>;
  if (error || !data) return <PublicLayout><ErrorBanner message={error || 'Player not found'} /></PublicLayout>;

  const { player, teams, stats } = data;
  return (
    <PublicLayout>
      <div className="space-y-6">
        <section className="flex flex-wrap items-center gap-5 rounded-2xl border border-[#E5D8C6] bg-white p-6">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#2A1742] text-2xl font-bold text-white">
            {initials(player.fullName)}
          </div>
          <div>
            <h1 className="text-3xl text-[#2A1742]">{player.fullName}</h1>
            <p className="mt-1 text-sm text-[#44474E]">
              {player.playingRole ? player.playingRole.replace(/_/g, ' ') : 'Player'}
              {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ''}
              {player.battingStyle ? ` · ${player.battingStyle}` : ''}
              {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {teams.map((t, i) => (
                <Link key={i} to={`/teams/${t.team?._id}`} className="rounded-full bg-[#FAECDB] px-3 py-0.5 text-xs font-semibold text-[#2A1742]">
                  {t.team?.name}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {!stats ? (
          <EmptyState title="No recorded matches yet" description="Career batting, bowling, and fielding stats populate automatically once this player appears in a scored match." />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Matches', value: stats.matchesPlayed },
              { label: 'Runs', value: stats.runs },
              { label: 'Strike Rate', value: stats.strikeRate.toFixed(1) },
              { label: 'Highest', value: stats.highestScore },
              { label: 'Wickets', value: stats.wickets },
              { label: 'Economy', value: stats.economy.toFixed(2) },
              { label: 'Best Bowling', value: stats.bestBowling },
              { label: 'Catches / RO', value: `${stats.catches} / ${stats.runOuts}` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-[#E5D8C6] bg-white p-4">
                <div className="text-xs font-semibold text-[#44474E]">{item.label}</div>
                <div className="tnum mt-1 text-2xl font-bold text-[#2A1742]">{item.value}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
