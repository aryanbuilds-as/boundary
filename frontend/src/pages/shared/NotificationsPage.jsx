import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDateTime } from '../../utils/format.js';

export function NotificationsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setItems(res.data.data.notifications || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    load();
  };

  return (
    <DashboardLayout
      title="Notifications"
      actions={items.some((i) => !i.isRead) ? <Button size="sm" variant="secondary" onClick={markAllRead}>Mark all read</Button> : null}
    >
      <ErrorBanner message={error} />
      {loading ? <LoadingSkeleton rows={3} /> : items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="Scorer assignments and match updates appear here." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div key={n._id} className={`rounded-xl border p-4 ${n.isRead ? 'border-[#E3E2E5] bg-white' : 'border-[#BFDBFE] bg-[#DBEAFE]/40'}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F2544]">{n.title}</h3>
                <span className="text-xs text-[#44474E]">{formatDateTime(n.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm text-[#1B1B1E]">{n.message}</p>
              {n.link && <Link to={n.link} className="mt-2 inline-block text-xs font-semibold text-[#0F2544] underline">Open</Link>}
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
