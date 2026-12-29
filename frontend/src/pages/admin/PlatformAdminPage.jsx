import React, { useEffect, useState } from 'react';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../store/AuthContext.jsx';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { LoadingSkeleton, ErrorBanner, PermissionDenied } from '../../components/common/UIStates.jsx';

export function PlatformAdminPage() {
  const { permissions } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!permissions?.isPlatformAdmin) {
      setLoading(false);
      return;
    }
    api
      .get('/platform/overview')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [permissions?.isPlatformAdmin]);

  if (!permissions?.isPlatformAdmin) {
    return (
      <DashboardLayout title="Platform Administration">
        <PermissionDenied message="This internal area is restricted to authorized PLATFORM_ADMIN operators." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Platform Administration" subtitle="Internal system-wide operator console">
      <ErrorBanner message={error} />
      {loading ? <LoadingSkeleton rows={3} /> : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            { label: 'Total Users', value: data?.counts?.totalUsers ?? 0 },
            { label: 'Platform Admins', value: data?.counts?.platformAdmins ?? 0 },
            { label: 'Tournaments', value: data?.counts?.totalTournaments ?? 0 },
            { label: 'Live Matches', value: data?.counts?.liveMatches ?? 0 },
            { label: 'Total Matches', value: data?.counts?.totalMatches ?? 0 },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-[#E5D8C6] bg-white p-4">
              <div className="text-xs font-semibold text-[#44474E]">{c.label}</div>
              <div className="tnum mt-1 text-2xl font-bold text-[#2A1742]">{c.value}</div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
