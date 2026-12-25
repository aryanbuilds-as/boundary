import React, { useEffect, useState } from 'react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDateTime } from '../../utils/format.js';

export function ActivityHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/activity')
      .then((res) => setLogs(res.data.data.logs || []))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Activity & Audit History" subtitle="Authorized admin-only scoring, override, and assignment logs">
      <ErrorBanner message={error} />
      {loading ? <LoadingSkeleton rows={4} /> : logs.length === 0 ? (
        <EmptyState title="No audit activity recorded" description="Actions inside your managed tournaments will appear here chronologically." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#C4C6CF] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E3E2E5] bg-[#F5F3F6] text-xs font-semibold text-[#44474E]">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E2E5]">
              {logs.map((l) => (
                <tr key={l._id}>
                  <td className="px-4 py-2.5 font-[Red_Hat_Mono] text-xs text-[#44474E] whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold text-[#0F2544]">@{l.actorUserId?.username || 'system'}</td>
                  <td className="px-4 py-2.5"><span className="rounded bg-[#EFEDF0] px-2 py-0.5 text-xs font-semibold">{l.action}</span></td>
                  <td className="px-4 py-2.5 text-xs text-[#1B1B1E]">{l.summary}{l.reason ? ` — Reason: ${l.reason}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardLayout>
  );
}
