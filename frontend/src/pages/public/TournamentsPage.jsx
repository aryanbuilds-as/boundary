import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trophy, Search } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate } from '../../utils/format.js';

export function TournamentsPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [format, setFormat] = useState('');
  const [status, setStatus] = useState('');
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const query = {};
      if (q.trim()) query.q = q.trim();
      if (format) query.format = format;
      if (status) query.status = status;
      const res = await api.get('/tournaments', { params: query });
      setTournaments(res.data.data.tournaments || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [format, status]);

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[#2A1742]">Tournament directory</h1>
            <p className="text-sm text-[#44474E]">Discover public cricket leagues and championships.</p>
          </div>
          <Link to="/admin/tournaments/new" className="rounded-lg bg-[#2A1742] px-4 py-2 text-sm font-semibold text-white hover:bg-[#230E36]">
            Create Tournament
          </Link>
        </div>

        <div className="flex flex-wrap gap-3 rounded-xl border border-[#E5D8C6] bg-white p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setParams(q ? { q } : {});
              load();
            }}
            className="flex flex-1 min-w-[200px] items-center gap-2 rounded-lg border border-[#E5D8C6] px-3 py-1.5"
          >
            <Search className="h-4 w-4 text-[#44474E]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or city..."
              className="flex-1 text-sm focus:outline-none"
            />
          </form>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
            <option value="">All formats</option>
            <option value="T10">T10</option>
            <option value="T20">T20</option>
            <option value="ODI">ODI</option>
            <option value="CUSTOM">Custom</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
            <option value="">All statuses</option>
            <option value="LIVE">Live</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        <ErrorBanner message={error} onRetry={load} />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : tournaments.length === 0 ? (
          <EmptyState icon={Trophy} title="No tournaments match your search" description="Try clearing filters or create a new tournament." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((t) => (
              <Link key={t._id} to={`/tournaments/${t.slug}`} className="block rounded-xl border border-[#E5D8C6] bg-white p-5 hover:border-[#2A1742]">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded bg-[#FAECDB] px-2 py-0.5 text-xs font-semibold text-[#2A1742]">{t.format} · {t.oversPerInnings} ov</span>
                  <StatusBadge status={t.status} />
                </div>
                <h2 className="text-lg text-[#2A1742]">{t.name}</h2>
                <p className="mt-1 line-clamp-2 text-xs text-[#44474E]">{t.description || 'Public cricket tournament'}</p>
                <p className="mt-3 text-xs font-medium text-[#44474E]">
                  {t.location || 'TBD'} · {formatDate(t.startDate)} – {formatDate(t.endDate)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
