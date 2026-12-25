import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';

export function MvpFormulaPanel({ formulaVersion = '1.0', benchmarks = null }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-[#C4C6CF] bg-[#F5F3F6]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#0F2544] cursor-pointer"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          <span>How MVP is calculated (Formula v{formulaVersion})</span>
        </span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && (
        <div className="border-t border-[#E3E2E5] px-4 py-3 text-xs text-[#44474E] space-y-2">
          <p>
            Configurable platform formula (not an official ICC or CricHeroes algorithm). Every base contribution is multiplied by a deterministic pressure factor{' '}
            <code className="font-[Red_Hat_Mono] text-[#0F2544]">(1 + 0.5 × P)</code> where <code className="font-[Red_Hat_Mono]">P ∈ [0, 1]</code>.
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Batting:</strong> Runs/10 + 0.25×(4s) + 0.5×(6s) + Strike-Rate bonus (0 to +3 vs par SR).</li>
            <li><strong>Bowling:</strong> 3.5×Wickets (bowler-credited only) + 0.05×Dots + 2×Maidens + Economy bonus (-2 to +3 vs par econ).</li>
            <li><strong>Fielding:</strong> Catch +2, Stumping +3, Direct-hit run-out +4, Assisted run-out +3, Verified run-save +1 per 5 runs.</li>
            <li><strong>Selection rule:</strong> On completion, if a winning-team player is in the top three, the highest-ranked winning-team player is automatically declared Man of the Match; otherwise the overall highest-ranked player wins.</li>
          </ul>
          {benchmarks && (
            <p className="tnum text-[#1B1B1E] font-medium pt-1">
              Active {benchmarks.format} benchmarks — Par SR: {benchmarks.parStrikeRateFirstInnings} (1st) / {benchmarks.parStrikeRateSecondInnings} (2nd) · Par Econ: {benchmarks.parEconomyRate}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
