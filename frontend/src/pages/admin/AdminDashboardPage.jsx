import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Plus, ClipboardList, Settings } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../store/AuthContext.jsx';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate } from '../../utils/format.js';

export function AdminDashboardPage() {
  const { permissions } = useAuth();
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/tournaments', { params: { mine: 'true' } })
      .then((res) => setTournaments(res.data.data.tournaments || []))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Manage tournaments you administer, teams, players, fixtures, and scorers"
      actions={
        <Link to="/admin/tournaments/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#BE123C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9F1239]">
          <Plus className="h-4 w-4" />
          New Tournament
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#C4C6CF] bg-white p-5">
            <div className="text-xs font-semibold text-[#44474E]">Tournaments Managed</div>
            <div className="tnum mt-1 text-3xl font-bold text-[#0F2544]">{tournaments.length}</div>
          </div>
          <div className="rounded-xl border border-[#C4C6CF] bg-white p-5">
            <div className="text-xs font-semibold text-[#44474E]">Assigned Scorer Matches</div>
            <div className="tnum mt-1 text-3xl font-bold text-[#076C50]">{permissions?.assignedScorerMatchIds?.length || 0}</div>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-[#C4C6CF] bg-[#0F2544] p-5 text-white">
            <div className="text-xs font-semibold text-[#D6E3FF]">Quick Actions</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link to="/admin/tournaments/new" className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Create Tournament</Link>
              <Link to="/scorer" className="inline-flex items-center gap-1 rounded-lg bg-[#076C50] px-3 py-1.5 text-xs font-semibold">
                <ClipboardList className="h-3.5 w-3.5" /> Scorer View
              </Link>
            </div>
          </div>
        </div>

        <ErrorBanner message={error} />

        <section className="space-y-3">
          <h2 className="text-xl text-[#0F2544]">Your tournaments</h2>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : tournaments.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No tournaments created yet"
              description="Any registered user can create a tournament and automatically becomes the admin of that tournament only."
              action={
                <Link to="/admin/tournaments/new" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2544] px-4 py-2 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> Create Your First Tournament
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {tournaments.map((t) => (
                <div key={t._id} className="rounded-xl border border-[#C4C6CF] bg-white p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded bg-[#EFEDF0] px-2 py-0.5 text-xs font-semibold text-[#0F2544]">{t.format} · {t.oversPerInnings} ov</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="text-lg text-[#0F2544]">{t.name}</h3>
                  <p className="mt-1 text-xs text-[#44474E]">{t.location || 'TBD'} · {formatDate(t.startDate)} – {formatDate(t.endDate)}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link to={`/admin/tournaments/${t._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2544] px-3 py-1.5 text-xs font-semibold text-white">
                      <Settings className="h-3.5 w-3.5" /> Manage
                    </Link>
                    <Link to={`/tournaments/${t.slug}`} className="rounded-lg border border-[#C4C6CF] px-3 py-1.5 text-xs font-semibold text-[#0F2544] hover:bg-[#F5F3F6]">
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
