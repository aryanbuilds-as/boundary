import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';

export function RankingsPage() {
  const [category, setCategory] = useState('batting');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get('/rankings', { params: { category } })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [category]);

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl text-[#0F2544]">Player rankings</h1>
            <p className="text-sm text-[#44474E]">Transparent statistical rankings derived strictly from recorded matches.</p>
          </div>
          <div className="flex gap-2">
            {['batting', 'bowling', 'all-round'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold capitalize cursor-pointer ${category === c ? 'bg-[#0F2544] text-white' : 'border border-[#C4C6CF] bg-white text-[#44474E]'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        {data?.methodology && (
          <div className="rounded-lg border border-[#C4C6CF] bg-[#F5F3F6] px-4 py-3 text-xs text-[#44474E]">
            <strong>Methodology:</strong> {data.methodology}
          </div>
        )}
        <ErrorBanner message={error} />
        {loading ? <LoadingSkeleton rows={4} /> : !data?.rankings?.length ? (
          <EmptyState title="No rankings available yet" description="Rankings appear automatically once matches are scored." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#C4C6CF] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E3E2E5] bg-[#F5F3F6] text-xs font-semibold text-[#44474E]">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E2E5]">
                {data.rankings.map((r) => (
                  <tr key={r.playerId}>
                    <td className="tnum px-4 py-3 font-bold text-[#0F2544]">#{r.rank}</td>
                    <td className="px-4 py-3"><Link to={`/players/${r.playerId}`} className="font-semibold text-[#0F2544] hover:underline">{r.fullName}</Link></td>
                    <td className="px-4 py-3 text-[#44474E]">{r.teamName}</td>
                    <td className="tnum px-4 py-3 text-right font-bold text-[#076C50]">{r.rating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
