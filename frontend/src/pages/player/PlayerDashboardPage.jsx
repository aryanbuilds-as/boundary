import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck, Info } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../store/AuthContext.jsx';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function PlayerDashboardPage() {
  const { permissions } = useAuth();
  const linked = permissions?.linkedPlayerProfile;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(linked));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!linked?._id) return;
    api
      .get(`/players/${linked._id}`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [linked?._id]);

  return (
    <DashboardLayout title="Player Dashboard" subtitle="Your linked cricket profile, career stats, and match history">
      {!linked ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#DBEAFE] p-4 text-sm text-[#1E3A8A]">
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <strong>Your account is not linked to a cricket player profile yet.</strong>
              <p className="mt-1">
                Authorized tournament admins create player profiles using your full name and mobile number. Self-service player profile creation is not enabled in this release.
              </p>
            </div>
          </div>
          <EmptyState
            icon={UserCheck}
            title="No linked player profile"
            description="Once your profile is securely linked through the verified claim flow, your career statistics and match history will appear here."
            action={
              <Link to="/admin/tournaments/new" className="rounded-lg bg-[#0F2544] px-4 py-2 text-sm font-semibold text-white">
                Create a Tournament Instead
              </Link>
            }
          />
        </div>
      ) : loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorBanner message={error} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C4C6CF] bg-white p-5">
            <div>
              <h2 className="text-2xl text-[#0F2544]">{data?.player?.fullName || linked.fullName}</h2>
              <p className="text-sm text-[#44474E]">
                {linked.playingRole?.replace(/_/g, ' ') || 'Player'} {linked.jerseyNumber != null ? `· #${linked.jerseyNumber}` : ''}
              </p>
            </div>
            <Link to={`/players/${linked._id}`} className="rounded-lg border border-[#C4C6CF] px-4 py-2 text-sm font-semibold text-[#0F2544] hover:bg-[#F5F3F6]">
              View Public Profile
            </Link>
          </div>
          {!data?.stats ? (
            <EmptyState title="No match stats recorded yet" description="Play in a scored match to see your batting, bowling, and fielding statistics here." />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Matches', value: data.stats.matchesPlayed },
                { label: 'Runs', value: data.stats.runs },
                { label: 'Wickets', value: data.stats.wickets },
                { label: 'Strike Rate', value: data.stats.strikeRate.toFixed(1) },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-[#C4C6CF] bg-white p-4">
                  <div className="text-xs font-semibold text-[#44474E]">{s.label}</div>
                  <div className="tnum mt-1 text-2xl font-bold text-[#0F2544]">{s.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
