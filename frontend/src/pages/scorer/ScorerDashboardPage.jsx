import React, { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function ScorerDashboardPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/scorer/matches')
      .then((res) => setMatches(res.data.data.matches || []))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Scorer Dashboard" subtitle="Matches explicitly assigned to your account for live scoring">
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No matches assigned to you"
          description="Being a player does not grant scoring permission. A tournament admin must explicitly assign you as scorer for a match."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {matches.map((m) => (
            <MatchCard key={m._id} match={m} linkTo={`/scorer/matches/${m._id}`} />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
