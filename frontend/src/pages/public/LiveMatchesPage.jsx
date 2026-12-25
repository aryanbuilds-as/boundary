import React, { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function LiveMatchesPage() {
  const [matches, setMatches] = useState([]);
  const [format, setFormat] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { status: 'LIVE,INNINGS_BREAK' };
      if (format) params.format = format;
      const res = await api.get('/matches', { params });
      setMatches(res.data.data.matches || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [format]);

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[#0F2544]">Live matches</h1>
            <p className="text-sm text-[#44474E]">In-progress matches updating in real time.</p>
          </div>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            aria-label="Filter by format"
            className="rounded-lg border border-[#C4C6CF] bg-white px-3 py-2 text-sm text-[#1B1B1E]"
          >
            <option value="">All formats</option>
            <option value="T10">T10</option>
            <option value="T20">T20</option>
            <option value="ODI">ODI</option>
            <option value="CUSTOM">Custom</option>
          </select>
        </div>
        <ErrorBanner message={error} onRetry={load} />
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : matches.length === 0 ? (
          <EmptyState icon={Radio} title="No live matches found" description="No matches are currently live for the selected filter." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => <MatchCard key={m._id} match={m} />)}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
