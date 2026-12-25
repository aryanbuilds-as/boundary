import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Trash2, UserMinus } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function TeamProfilePage() {
  const { teamId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/teams/${teamId}`);
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    load();
  }, [load]);

  const removeFromTeam = async (player) => {
    if (!player.tournamentId) return;
    if (!window.confirm(`Remove "${player.fullName}" from "${data.team.name}"? Their player profile stays in the tournament.`)) return;
    setMsg('');
    setError('');
    try {
      await api.delete(`/tournaments/${player.tournamentId}/teams/${teamId}/players/${player._id}`);
      setMsg(`Removed "${player.fullName}" from ${data.team.name}.`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const deletePlayer = async (player) => {
    if (!player.tournamentId) return;
    if (!window.confirm(`Delete player "${player.fullName}" from the tournament?`)) return;
    setMsg('');
    setError('');
    try {
      await api.delete(`/tournaments/${player.tournamentId}/players/${player._id}`);
      setMsg(`Deleted player "${player.fullName}".`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <PublicLayout><LoadingSkeleton rows={3} /></PublicLayout>;
  if (!data) return <PublicLayout><ErrorBanner message={error || 'Team not found'} onRetry={load} /></PublicLayout>;

  const { team, squad, matches } = data;
  return (
    <PublicLayout>
      <div className="space-y-6">
        <ErrorBanner message={error} />
        {msg && <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-2.5 text-sm text-[#064E3B]">{msg}</div>}

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C4C6CF] bg-white p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ backgroundColor: team.primaryColor || '#0F2544' }}>
              {team.shortName}
            </div>
            <div>
              <h1 className="text-3xl text-[#0F2544]">{team.name}</h1>
              <p className="text-sm text-[#44474E]">{team.city || 'Cricket Club'} · {squad.length} player{squad.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          {data.canManage && data.manageableTournamentIds?.[0] && (
            <Link
              to={`/admin/tournaments/${data.manageableTournamentIds[0]}`}
              className="rounded-lg border border-[#C4C6CF] px-3.5 py-2 text-xs font-semibold text-[#0F2544] hover:bg-[#F5F3F6]"
            >
              Manage in Tournament
            </Link>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl text-[#0F2544]">Squad</h2>
          {squad.length === 0 ? <EmptyState title="No players in squad yet" /> : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {squad.map((p) => (
                <div
                  key={`${p._id}-${p.tournamentId || 'global'}`}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#C4C6CF] bg-white px-4 py-3 hover:border-[#0F2544]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/players/${p._id}`} className="truncate font-semibold text-[#0F2544] hover:underline">
                      {p.fullName}
                    </Link>
                    <span className="shrink-0 text-xs text-[#44474E]">{p.playingRole?.replace(/_/g, ' ') || 'Player'}</span>
                  </div>
                  {p.canManage && p.tournamentId && (
                    <div className="flex items-center gap-1.5 border-t border-[#E3E2E5] pt-2">
                      <button
                        type="button"
                        onClick={() => removeFromTeam(p)}
                        aria-label={`Remove ${p.fullName} from ${team.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#78350F] hover:bg-[#FDE68A] cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePlayer(p)}
                        aria-label={`Delete ${p.fullName}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFE4E6] px-2.5 py-1 text-xs font-semibold text-[#881337] hover:bg-[#FECDD3] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl text-[#0F2544]">Fixtures &amp; results</h2>
          {matches.length === 0 ? <EmptyState title="No matches recorded for this team" /> : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{matches.map((m) => <MatchCard key={m._id} match={m} />)}</div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
