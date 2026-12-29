import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, TrendingUp, TrendingDown } from 'lucide-react';
import { EmptyState, Modal } from '../common/UIStates.jsx';
import { formatDateTime } from '../../utils/format.js';

function formatNrr(val) {
  const num = Number(val || 0);
  return num > 0 ? `+${num.toFixed(3)}` : num.toFixed(3);
}

export function PointsTable({
  rows = [],
  tournamentSlug = null,
  tieBreakRules = ['POINTS', 'NRR'],
  lastUpdatedAt = null,
  isSimulation = false,
}) {
  const [breakdownRow, setBreakdownRow] = useState(null);
  const hasPlayed = rows.some((r) => (r.played || 0) > 0);

  if (!rows.length || (!isSimulation && !hasPlayed)) {
    return (
      <EmptyState
        title="The leaderboard will appear when the first match is completed."
        description="Official team points, tie-breaks, and Net Run Rate calculate automatically from verified match scorecards."
      />
    );
  }

  const teamLink = (teamId) =>
    tournamentSlug ? `/tournaments/${tournamentSlug}/teams/${teamId}` : `/teams/${teamId}`;

  return (
    <div className="space-y-2">
      <div className={`rounded-xl border overflow-hidden bg-white ${isSimulation ? 'border-[#FDE68A]' : 'border-[#E5D8C6]'}`}>
        {isSimulation && (
          <div className="flex items-center justify-between gap-2 bg-[#FEF3C7] px-4 py-2 text-xs font-semibold text-[#78350F] border-b border-[#FDE68A]">
            <span>Simulated projected points table — NOT official standings</span>
          </div>
        )}

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-xs font-semibold text-[#44474E]">
              <tr>
                <th className="px-4 py-3">POS</th>
                <th className="px-4 py-3">TEAM</th>
                <th className="px-3 py-3 text-right">P</th>
                <th className="px-3 py-3 text-right">W</th>
                <th className="px-3 py-3 text-right">L</th>
                <th className="px-3 py-3 text-right">T</th>
                <th className="px-3 py-3 text-right">NR</th>
                <th className="px-3 py-3 text-right">PTS</th>
                <th className="px-4 py-3 text-right">NRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE2D3]">
              {rows.map((r) => (
                <tr key={r.teamId} className="hover:bg-[#FFF8F3]">
                  <td className="tnum px-4 py-3 font-bold text-[#2A1742]">
                    <div className="inline-flex items-center gap-1.5">
                      <span>{r.position}</span>
                      {isSimulation && r.positionChange > 0 && (
                        <span className="inline-flex items-center text-[11px] font-semibold text-[#006C4A]">
                          <TrendingUp className="h-3 w-3" />+{r.positionChange}
                        </span>
                      )}
                      {isSimulation && r.positionChange < 0 && (
                        <span className="inline-flex items-center text-[11px] font-semibold text-[#B02D21]">
                          <TrendingDown className="h-3 w-3" />{r.positionChange}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Link to={teamLink(r.teamId)} className="inline-flex items-center gap-2.5 font-semibold text-[#2A1742] hover:underline">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
                        style={{ backgroundColor: r.primaryColor || '#2A1742' }}
                      >
                        {r.shortName || r.teamName?.slice(0, 2).toUpperCase()}
                      </span>
                      <span>{r.teamName}</span>
                    </Link>
                  </td>
                  <td className="tnum px-3 py-3 text-right">{r.played}</td>
                  <td className="tnum px-3 py-3 text-right text-[#006C4A] font-semibold">{r.won}</td>
                  <td className="tnum px-3 py-3 text-right">{r.lost}</td>
                  <td className="tnum px-3 py-3 text-right">{r.tied}</td>
                  <td className="tnum px-3 py-3 text-right">{r.noResult}</td>
                  <td className="tnum px-3 py-3 text-right font-bold text-[#2A1742]">{r.points}</td>
                  <td className="tnum px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setBreakdownRow(r)}
                      className="inline-flex items-center gap-1 font-semibold text-[#2A1742] hover:underline cursor-pointer"
                      title="View NRR breakdown"
                    >
                      <span>{formatNrr(r.nrr)}</span>
                      <Info className="h-3 w-3 text-[#74777E]" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile stacked rows */}
        <div className="divide-y divide-[#EDE2D3] md:hidden">
          {rows.map((r) => (
            <div key={r.teamId} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="tnum flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2A1742] text-xs font-bold text-white">
                    {r.position}
                  </span>
                  <Link to={teamLink(r.teamId)} className="truncate font-semibold text-[#2A1742]">
                    {r.teamName}
                  </Link>
                </div>
                <span className="tnum rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-xs font-bold text-[#064E3B]">
                  {r.points} pts
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-5 gap-2 text-center text-xs tnum">
                <div className="rounded bg-[#FFF2E1] py-1"><div className="text-[#44474E]">P</div><div className="font-semibold">{r.played}</div></div>
                <div className="rounded bg-[#FFF2E1] py-1"><div className="text-[#44474E]">W</div><div className="font-semibold text-[#006C4A]">{r.won}</div></div>
                <div className="rounded bg-[#FFF2E1] py-1"><div className="text-[#44474E]">L</div><div className="font-semibold">{r.lost}</div></div>
                <div className="rounded bg-[#FFF2E1] py-1"><div className="text-[#44474E]">T/NR</div><div className="font-semibold">{r.tied}/{r.noResult}</div></div>
                <button
                  type="button"
                  onClick={() => setBreakdownRow(r)}
                  className="rounded bg-[#FFF2E1] py-1 cursor-pointer hover:bg-[#F4E6D5]"
                >
                  <div className="text-[#44474E]">NRR</div>
                  <div className="font-semibold text-[#2A1742]">{formatNrr(r.nrr)}</div>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#44474E]">
        <span>
          <strong>Ranking order:</strong> {tieBreakRules.map((t) => t.replace(/_/g, ' ')).join(' → ')} (full-precision NRR used; rounded to 3 dp for display)
        </span>
        {lastUpdatedAt && <span>Last updated: {formatDateTime(lastUpdatedAt)}</span>}
      </div>

      <Modal
        open={Boolean(breakdownRow)}
        onClose={() => setBreakdownRow(null)}
        title={breakdownRow ? `${breakdownRow.teamName} — NRR Breakdown` : 'NRR Breakdown'}
      >
        {breakdownRow && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#FFF2E1] p-3">
                <div className="text-xs text-[#44474E]">Runs scored / Overs faced</div>
                <div className="tnum mt-1 font-bold text-[#2A1742]">
                  {breakdownRow.runsScored} / {breakdownRow.oversFacedForNrr || '0.0'} ov
                </div>
                <div className="tnum text-xs text-[#44474E]">
                  ({breakdownRow.ballsFacedForNrr} legal balls · RR {Number(breakdownRow.runRateFor || 0).toFixed(3)})
                </div>
              </div>
              <div className="rounded-lg bg-[#FFF2E1] p-3">
                <div className="text-xs text-[#44474E]">Runs conceded / Overs bowled</div>
                <div className="tnum mt-1 font-bold text-[#2A1742]">
                  {breakdownRow.runsConceded} / {breakdownRow.oversBowledForNrr || '0.0'} ov
                </div>
                <div className="tnum text-xs text-[#44474E]">
                  ({breakdownRow.ballsBowledForNrr} legal balls · RR {Number(breakdownRow.runRateAgainst || 0).toFixed(3)})
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-[#2A1742] p-4 text-center text-white">
              <div className="text-xs text-[#FDE68A]">Net Run Rate (RR For − RR Against)</div>
              <div className="tnum mt-1 text-3xl font-bold">{formatNrr(breakdownRow.nrr)}</div>
            </div>
            <p className="text-xs text-[#44474E]">
              Calculated from aggregate runs and integer legal balls (never averaged across matches). All-out innings use the full allotted/revised quota of overs; super overs are excluded.
            </p>
            {tournamentSlug && (
              <div className="flex justify-end gap-2">
                <Link
                  to={`/tournaments/${tournamentSlug}/teams/${breakdownRow.teamId}`}
                  onClick={() => setBreakdownRow(null)}
                  className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742]"
                >
                  Open Team Detail
                </Link>
                <Link
                  to={`/tournaments/${tournamentSlug}/nrr-prediction?team=${breakdownRow.teamId}`}
                  onClick={() => setBreakdownRow(null)}
                  className="rounded-lg bg-[#006C4A] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Simulate Scenarios
                </Link>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
