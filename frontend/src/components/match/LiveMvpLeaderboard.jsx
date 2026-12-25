import React from 'react';
import { Trophy } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { MvpFormulaPanel } from './MvpFormulaPanel.jsx';
import { initials } from '../../utils/format.js';

/**
 * Live MVP Leaderboard — strictly provisional during live play.
 * NEVER renders "Accept Prediction" or any admin approval action.
 */
export function LiveMvpLeaderboard({ mvpLeaderboard, loading = false, disconnected = false }) {
  const topThree = mvpLeaderboard?.topThree || [];

  return (
    <section className="rounded-xl border border-[#C4C6CF] bg-white p-5 space-y-4" aria-label="Live MVP Leaderboard">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Trophy className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
            <h2 className="text-lg text-[#0F2544]">Live MVP Leaderboard</h2>
            <StatusBadge status="PROVISIONAL" />
          </div>
          <p className="mt-1 text-xs text-[#44474E]">
            Provisional rankings based on current match performance. Rankings may change as the match progresses. Final Man of the Match is generated automatically when the match is completed.
          </p>
        </div>
        {disconnected && <StatusBadge status="OFFLINE" label="Updates paused" />}
      </div>

      {loading ? (
        <div className="space-y-2.5" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-[#EFEDF0]" />
          ))}
        </div>
      ) : topThree.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#C4C6CF] bg-[#F5F3F6] p-4 text-sm text-[#44474E]">
          No usable player statistics yet. Rankings will appear as deliveries are recorded.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {topThree.map((p) => (
            <div
              key={p.playerId}
              className="flex flex-col justify-between rounded-xl border border-[#C4C6CF] bg-[#F5F3F6] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tnum ${
                      p.rank === 1
                        ? 'bg-[#0F2544] text-white'
                        : p.rank === 2
                          ? 'bg-[#076C50] text-white'
                          : 'bg-[#E3E2E5] text-[#1B1B1E]'
                    }`}
                  >
                    #{p.rank}
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white border border-[#C4C6CF] text-xs font-bold text-[#0F2544]">
                    {initials(p.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#1B1B1E]">{p.fullName}</div>
                    <div className="truncate text-xs text-[#44474E]">{p.teamName || p.teamShortName}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="tnum text-xl font-bold text-[#0F2544]">{Number(p.finalScore).toFixed(2)}</div>
                  <div className="text-[11px] font-semibold text-[#44474E]">MVP pts{p.isTied ? ' (Tied)' : ''}</div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[#E3E2E5] pt-2.5 text-center text-[11px]">
                <div className="rounded bg-white px-1.5 py-1">
                  <div className="text-[#44474E]">Bat</div>
                  <div className="tnum font-semibold text-[#1B1B1E]">{Number(p.components?.battingAdjusted ?? 0).toFixed(1)}</div>
                </div>
                <div className="rounded bg-white px-1.5 py-1">
                  <div className="text-[#44474E]">Bowl</div>
                  <div className="tnum font-semibold text-[#1B1B1E]">{Number(p.components?.bowlingAdjusted ?? 0).toFixed(1)}</div>
                </div>
                <div className="rounded bg-white px-1.5 py-1">
                  <div className="text-[#44474E]">Field</div>
                  <div className="tnum font-semibold text-[#1B1B1E]">{Number(p.components?.fieldingAdjusted ?? 0).toFixed(1)}</div>
                </div>
              </div>

              <div className="mt-2 tnum text-[11px] text-[#44474E] truncate">
                {p.batting?.balls > 0 ? `${p.batting.runs}(${p.batting.balls})` : 'DNB'} ·{' '}
                {p.bowling?.legalBalls > 0 ? `${p.bowling.wickets}/${p.bowling.runsConceded}` : '0 wkt'}
                {p.fielding?.catches > 0 ? ` · ${p.fielding.catches}c` : ''}
              </div>
            </div>
          ))}
        </div>
      )}

      {topThree.length > 0 && topThree.length < 3 && (
        <p className="text-xs text-[#44474E]">Showing {topThree.length} eligible player{topThree.length === 1 ? '' : 's'} with recorded participation so far.</p>
      )}

      <MvpFormulaPanel formulaVersion={mvpLeaderboard?.formulaVersion || '1.0'} benchmarks={mvpLeaderboard?.benchmarks} />
    </section>
  );
}
