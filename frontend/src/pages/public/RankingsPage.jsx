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
            <h1 className="text-3xl text-[#2A1742]">Player rankings</h1>
            <p className="text-sm text-[#44474E]">Transparent statistical rankings derived strictly from recorded matches.</p>
          </div>
          <div className="no-scrollbar scroll-x-touch flex w-full gap-2 sm:w-auto">
            {['batting', 'bowling', 'all-round'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold capitalize cursor-pointer ${category === c ? 'bg-[#2A1742] text-white' : 'border border-[#E5D8C6] bg-white text-[#44474E]'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        {data?.methodology && (
          <div className="rounded-lg border border-[#E5D8C6] bg-[#FFF2E1] px-4 py-3 text-xs text-[#44474E]">
            <strong>Methodology:</strong> {data.methodology}
          </div>
        )}
        <ErrorBanner message={error} />
        {loading ? <LoadingSkeleton rows={4} /> : !data?.rankings?.length ? (
          <EmptyState title="No rankings available yet" description="Rankings appear automatically once matches are scored." />
        ) : (
          <div className="scroll-x-touch rounded-xl border border-[#E5D8C6] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-[11px] sm:text-xs font-semibold text-[#44474E]">
                <tr>
                  <th className="px-2.5 py-3 sm:px-4">Rank</th>
                  <th className="sticky left-0 z-10 min-w-[120px] bg-[#FFF2E1] px-2.5 py-3 sm:px-4">Player</th>
                  <th className="px-2.5 py-3 sm:px-4">Team</th>
                  <th className="px-2.5 py-3 text-right sm:px-4">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE2D3]">
                {data.rankings.map((r) => (
                  <tr key={r.playerId} className="group hover:bg-[#FFF8F3]">
                    <td className="tnum px-2.5 py-3 font-bold text-[#2A1742] sm:px-4">#{r.rank}</td>
                    <td className="sticky left-0 z-10 bg-white px-2.5 py-3 group-hover:bg-[#FFF8F3] sm:px-4"><Link to={`/players/${r.playerId}`} className="font-semibold text-[#2A1742] hover:underline">{r.fullName}</Link></td>
                    <td className="px-2.5 py-3 text-[#44474E] sm:px-4">{r.teamName}</td>
                    <td className="tnum px-2.5 py-3 text-right font-bold text-[#006C4A] sm:px-4">{r.rating}</td>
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
