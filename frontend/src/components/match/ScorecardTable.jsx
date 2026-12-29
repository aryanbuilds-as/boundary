import React from 'react';
import { Link } from 'react-router-dom';

export function ScorecardTable({ innings, teamName }) {
  if (!innings) return null;
  const sc = innings.scorecard || { batting: [], bowling: [], fallOfWickets: [] };
  const extras = innings.extras || {};

  return (
    <div className="rounded-xl border border-[#E5D8C6] bg-white overflow-hidden">
      <div className="flex items-center justify-between bg-[#2A1742] px-4 py-3 text-white">
        <h3 className="text-base">{teamName || `Innings ${innings.inningsNumber}`}</h3>
        <span className="tnum text-base font-bold">
          {innings.totalRuns}/{innings.wickets}{' '}
          <span className="text-xs font-normal text-[#FDE68A]">
            ({Math.floor((innings.legalBalls || 0) / 6)}.{(innings.legalBalls || 0) % 6} ov)
          </span>
        </span>
      </div>

      <div className="scroll-x-touch">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-[11px] sm:text-xs font-semibold text-[#44474E]">
            <tr>
              <th className="sticky left-0 z-10 min-w-[130px] bg-[#FFF2E1] px-3 py-2.5 sm:px-4">Batter</th>
              <th className="px-2 py-2.5 text-right sm:px-3">R</th>
              <th className="px-2 py-2.5 text-right sm:px-3">B</th>
              <th className="px-2 py-2.5 text-right sm:px-3">4s</th>
              <th className="px-2 py-2.5 text-right sm:px-3">6s</th>
              <th className="px-3 py-2.5 text-right sm:px-4">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE2D3]">
            {(sc.batting || []).map((b) => (
              <tr key={b.playerId} className="group hover:bg-[#FFF8F3]">
                <td className="sticky left-0 z-10 bg-white px-3 py-2.5 group-hover:bg-[#FFF8F3] sm:px-4">
                  <Link to={`/players/${b.playerId}`} className="font-semibold text-[#2A1742] hover:underline">
                    {b.name}
                  </Link>
                  <div
                    className={`text-[11px] sm:text-xs ${
                      b.isRetiredHurt && !b.isOut
                        ? 'font-medium text-[#B45309]'
                        : !b.isOut
                          ? 'font-medium text-[#006C4A]'
                          : 'text-[#44474E]'
                    }`}
                  >
                    {b.dismissalText || (b.isOut ? 'out' : b.isRetiredHurt ? 'retired hurt' : 'not out')}
                  </div>
                </td>
                <td className="tnum px-2 py-2.5 text-right font-bold sm:px-3">{b.runs}</td>
                <td className="tnum px-2 py-2.5 text-right text-[#44474E] sm:px-3">{b.balls}</td>
                <td className="tnum px-2 py-2.5 text-right text-[#44474E] sm:px-3">{b.fours}</td>
                <td className="tnum px-2 py-2.5 text-right text-[#44474E] sm:px-3">{b.sixes}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E] sm:px-4">{Number(b.strikeRate || 0).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#EDE2D3] bg-[#FFF2E1] px-3 py-2.5 text-xs text-[#44474E] sm:px-4">
        <span>
          <strong>Extras:</strong> <span className="tnum font-semibold text-[#211B10]">{extras.total || 0}</span> (wd {extras.wide || 0}, nb {extras.noBall || 0}, b {extras.bye || 0}, lb {extras.legBye || 0}, p {extras.penalty || 0})
        </span>
        <span className="tnum font-bold text-[#2A1742]">Total: {innings.totalRuns}/{innings.wickets}</span>
      </div>

      <div className="scroll-x-touch">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-[11px] sm:text-xs font-semibold text-[#44474E]">
            <tr>
              <th className="sticky left-0 z-10 min-w-[130px] bg-[#FFF2E1] px-3 py-2.5 sm:px-4">Bowler</th>
              <th className="px-2 py-2.5 text-right sm:px-3">O</th>
              <th className="px-2 py-2.5 text-right sm:px-3">M</th>
              <th className="px-2 py-2.5 text-right sm:px-3">R</th>
              <th className="px-2 py-2.5 text-right sm:px-3">W</th>
              <th className="px-3 py-2.5 text-right sm:px-4">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE2D3]">
            {(sc.bowling || []).map((bw) => (
              <tr key={bw.playerId} className="group hover:bg-[#FFF8F3]">
                <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#2A1742] group-hover:bg-[#FFF8F3] sm:px-4">
                  <Link to={`/players/${bw.playerId}`} className="hover:underline">{bw.name}</Link>
                </td>
                <td className="tnum px-2 py-2.5 text-right sm:px-3">{bw.overs}</td>
                <td className="tnum px-2 py-2.5 text-right text-[#44474E] sm:px-3">{bw.maidens}</td>
                <td className="tnum px-2 py-2.5 text-right text-[#44474E] sm:px-3">{bw.runsConceded}</td>
                <td className="tnum px-2 py-2.5 text-right font-bold text-[#B02D21] sm:px-3">{bw.wickets}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E] sm:px-4">{Number(bw.economy || 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sc.fallOfWickets?.length > 0 && (
        <div className="border-t border-[#EDE2D3] px-4 py-3 text-xs text-[#44474E]">
          <strong className="text-[#211B10]">Fall of wickets: </strong>
          {sc.fallOfWickets.map((f) => `${f.wicketNumber}-${f.runs} (${f.playerName}, ${f.overs} ov)`).join(' · ')}
        </div>
      )}
    </div>
  );
}
