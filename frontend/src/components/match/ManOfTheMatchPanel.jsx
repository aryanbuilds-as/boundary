import React from 'react';
import { Award, AlertTriangle } from 'lucide-react';
import { MvpFormulaPanel } from './MvpFormulaPanel.jsx';
import { initials } from '../../utils/format.js';

/**
 * Completed-match official Man of the Match panel (public-safe).
 * Automatically published on completion — never shows "Awaiting Admin Confirmation"
 * and never exposes private override reasons or admin identity.
 */
export function ManOfTheMatchPanel({ award, benchmarks = null }) {
  if (!award) {
    return (
      <section className="rounded-xl border border-[#E5D8C6] bg-[#FFF2E1] p-5">
        <div className="flex items-center gap-2 text-[#2A1742]">
          <Award className="h-5 w-5" />
          <h2 className="text-lg">Man of the Match</h2>
        </div>
        <p className="mt-2 text-sm text-[#44474E]">Award calculation is processing from the final recorded scorecard.</p>
      </section>
    );
  }

  if (award.awardStatus === 'UNAVAILABLE' || !award.winner) {
    return (
      <section className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-5 text-[#78350F]">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          <h2 className="text-lg">Man of the Match</h2>
        </div>
        <p className="mt-2 text-sm">{award.unavailableReason || 'Insufficient match statistics to declare an award.'}</p>
      </section>
    );
  }

  const w = award.winner;
  return (
    <section className="rounded-xl border-2 border-[#2A1742] bg-white p-5 space-y-4" aria-label="Man of the Match">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2A1742] text-white">
            <Award className="h-5 w-5" />
          </span>
          <h2 className="text-xl text-[#2A1742]">Man of the Match</h2>
        </div>
        <span className="inline-flex items-center rounded-full border border-[#A7F3D0] bg-[#D1FAE5] px-3 py-1 text-xs font-semibold text-[#064E3B]">
          {award.descriptor || 'System-Generated Award'}
        </span>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#2A1742] bg-[#FFF2E1] text-lg font-bold text-[#2A1742]">
            {initials(w.fullName)}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-2xl text-[#2A1742]">{w.fullName}</h3>
            <p className="text-sm font-medium text-[#44474E]">{w.teamName || w.teamShortName}</p>
            <p className="mt-1 tnum text-xs text-[#44474E]">
              Bat: {w.batting?.runs ?? 0}({w.batting?.balls ?? 0}) · Bowl: {w.bowling?.wickets ?? 0}/{w.bowling?.runsConceded ?? 0}
              {w.fielding ? ` · Field: ${(w.fielding.catches || 0) + (w.fielding.stumpings || 0) + (w.fielding.runOutsDirect || 0) + (w.fielding.runOutsAssisted || 0)} dismissal(s)` : ''}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-[#2A1742] px-5 py-3 text-center text-white shrink-0">
          <div className="tnum text-3xl font-bold">{Number(award.finalScore ?? w.finalScore ?? 0).toFixed(2)}</div>
          <div className="text-xs text-[#FDE68A]">Final MVP score</div>
        </div>
      </div>

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#44474E]">Why this player?</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[#EDE2D3] bg-[#FFF2E1] p-3">
            <div className="text-xs text-[#44474E]">Batting (adj.)</div>
            <div className="tnum text-lg font-bold text-[#2A1742]">{Number(w.components?.battingAdjusted ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#EDE2D3] bg-[#FFF2E1] p-3">
            <div className="text-xs text-[#44474E]">Bowling (adj.)</div>
            <div className="tnum text-lg font-bold text-[#2A1742]">{Number(w.components?.bowlingAdjusted ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#EDE2D3] bg-[#FFF2E1] p-3">
            <div className="text-xs text-[#44474E]">Fielding (adj.)</div>
            <div className="tnum text-lg font-bold text-[#2A1742]">{Number(w.components?.fieldingAdjusted ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#EDE2D3] bg-[#FFF2E1] p-3">
            <div className="text-xs text-[#44474E]">Pressure impact</div>
            <div className="tnum text-lg font-bold text-[#006C4A]">+{Number(w.components?.pressureBonus ?? 0).toFixed(2)}</div>
          </div>
        </div>
      </div>

      <MvpFormulaPanel formulaVersion={award.formulaVersion || '1.0'} benchmarks={benchmarks} />
    </section>
  );
}
