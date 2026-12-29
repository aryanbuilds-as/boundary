import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Plus, ClipboardList, Settings, Zap } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../store/AuthContext.jsx';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate, formatDateTime } from '../../utils/format.js';

export function AdminDashboardPage() {
  const { permissions } = useAuth();
  const [tournaments, setTournaments] = useState([]);
  const [singleMatches, setSingleMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/tournaments', { params: { mine: 'true' } }),
      api.get('/matches', { params: { mine: 'true' } }),
    ])
      .then(([tRes, mRes]) => {
        setTournaments(tRes.data.data.tournaments || []);
        setSingleMatches(mRes.data.data.matches || []);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Manage tournaments, single quick matches, teams, players, and scorers"
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/matches/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#006C4A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#05523D]">
            <Zap className="h-3.5 w-3.5" />
            Quick Match
          </Link>
          <Link to="/admin/tournaments/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#B02D21] px-3 py-2 text-xs font-semibold text-white hover:bg-[#8E120D]">
            <Plus className="h-3.5 w-3.5" />
            New Tournament
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#E5D8C6] bg-white p-5">
            <div className="text-xs font-semibold text-[#44474E]">Tournaments Managed</div>
            <div className="tnum mt-1 text-3xl font-bold text-[#2A1742]">{tournaments.length}</div>
          </div>
          <div className="rounded-xl border border-[#E5D8C6] bg-white p-5">
            <div className="text-xs font-semibold text-[#44474E]">Single Quick Matches</div>
            <div className="tnum mt-1 text-3xl font-bold text-[#006C4A]">{singleMatches.length}</div>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-[#E5D8C6] bg-[#2A1742] p-5 text-white">
            <div className="text-xs font-semibold text-[#FDE68A]">Quick Actions</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link to="/admin/matches/new" className="inline-flex items-center gap-1 rounded-lg bg-[#006C4A] px-3 py-1.5 text-xs font-semibold">
                <Zap className="h-3.5 w-3.5" /> Single Match
              </Link>
              <Link to="/admin/tournaments/new" className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Create Tournament</Link>
              <Link to="/scorer" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                <ClipboardList className="h-3.5 w-3.5" /> Scorer ({permissions?.assignedScorerMatchIds?.length || 0})
              </Link>
            </div>
          </div>
        </div>

        <ErrorBanner message={error} />

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl text-[#2A1742]">Your single matches (no tournament)</h2>
            <Link to="/admin/matches/new" className="text-xs font-semibold text-[#006C4A] hover:underline">+ Start new quick match</Link>
          </div>
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : singleMatches.length === 0 ? (
            <EmptyState
              icon={Zap}
              title="No single matches yet"
              description="Need to score one match right away? Create a quick match with just team names — complete player profiles later."
              action={
                <Link to="/admin/matches/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#006C4A] px-4 py-2 text-sm font-semibold text-white">
                  <Zap className="h-4 w-4" /> Create Quick Match
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {singleMatches.map((m) => (
                <div key={m._id} className="rounded-xl border border-[#E5D8C6] bg-white p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded bg-[#E0F2FE] px-2 py-0.5 text-xs font-semibold text-[#0C4A6E]">Single Match · {m.oversPerInnings} ov</span>
                    <StatusBadge status={m.status} />
                  </div>
                  <h3 className="text-lg text-[#2A1742]">
                    {m.teamAId?.name || 'Team A'} vs {m.teamBId?.name || 'Team B'}
                  </h3>
                  <p className="mt-1 text-xs text-[#44474E]">{m.venue || 'Ground TBD'} · {formatDateTime(m.scheduledAt)}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {m.status !== 'COMPLETED' && (
                      <Link to={`/scorer/matches/${m._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#006C4A] px-3 py-1.5 text-xs font-semibold text-white">
                        <ClipboardList className="h-3.5 w-3.5" /> Score Live
                      </Link>
                    )}
                    <Link to={`/admin/matches/${m._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A1742] px-3 py-1.5 text-xs font-semibold text-white">
                      <Settings className="h-3.5 w-3.5" /> Manage / Profiles
                    </Link>
                    <Link to={`/matches/${m._id}`} className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                      Public View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl text-[#2A1742]">Your tournaments</h2>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : tournaments.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No tournaments created yet"
              description="Any registered user can create a tournament and automatically becomes the admin of that tournament only."
              action={
                <Link to="/admin/tournaments/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A1742] px-4 py-2 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> Create Your First Tournament
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {tournaments.map((t) => (
                <div key={t._id} className="rounded-xl border border-[#E5D8C6] bg-white p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded bg-[#FAECDB] px-2 py-0.5 text-xs font-semibold text-[#2A1742]">{t.format} · {t.oversPerInnings} ov</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="text-lg text-[#2A1742]">{t.name}</h3>
                  <p className="mt-1 text-xs text-[#44474E]">{t.location || 'TBD'} · {formatDate(t.startDate)} – {formatDate(t.endDate)}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link to={`/admin/tournaments/${t._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A1742] px-3 py-1.5 text-xs font-semibold text-white">
                      <Settings className="h-3.5 w-3.5" /> Manage
                    </Link>
                    <Link to={`/tournaments/${t.slug}`} className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                      Public Page
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
