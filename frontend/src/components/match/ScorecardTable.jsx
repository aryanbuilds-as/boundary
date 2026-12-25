import React from 'react';
import { Link } from 'react-router-dom';

export function ScorecardTable({ innings, teamName }) {
  if (!innings) return null;
  const sc = innings.scorecard || { batting: [], bowling: [], fallOfWickets: [] };
  const extras = innings.extras || {};

  return (
    <div className="rounded-xl border border-[#C4C6CF] bg-white overflow-hidden">
      <div className="flex items-center justify-between bg-[#0F2544] px-4 py-3 text-white">
        <h3 className="text-base">{teamName || `Innings ${innings.inningsNumber}`}</h3>
        <span className="tnum text-base font-bold">
          {innings.totalRuns}/{innings.wickets}{' '}
          <span className="text-xs font-normal text-[#D6E3FF]">
            ({Math.floor((innings.legalBalls || 0) / 6)}.{(innings.legalBalls || 0) % 6} ov)
          </span>
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E3E2E5] bg-[#F5F3F6] text-xs font-semibold text-[#44474E]">
            <tr>
              <th className="px-4 py-2.5">Batter</th>
              <th className="px-3 py-2.5 text-right">R</th>
              <th className="px-3 py-2.5 text-right">B</th>
              <th className="px-3 py-2.5 text-right">4s</th>
              <th className="px-3 py-2.5 text-right">6s</th>
              <th className="px-4 py-2.5 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E2E5]">
            {(sc.batting || []).map((b) => (
              <tr key={b.playerId} className="hover:bg-[#FBF9FC]">
                <td className="px-4 py-2.5">
                  <Link to={`/players/${b.playerId}`} className="font-semibold text-[#0F2544] hover:underline">
                    {b.name}
                  </Link>
                  <div
                    className={`text-xs ${
                      b.isRetiredHurt && !b.isOut
                        ? 'font-medium text-[#B45309]'
                        : !b.isOut
                          ? 'font-medium text-[#076C50]'
                          : 'text-[#44474E]'
                    }`}
                  >
                    {b.dismissalText || (b.isOut ? 'out' : b.isRetiredHurt ? 'retired hurt' : 'not out')}
                  </div>
                </td>
                <td className="tnum px-3 py-2.5 text-right font-bold">{b.runs}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{b.balls}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{b.fours}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{b.sixes}</td>
                <td className="tnum px-4 py-2.5 text-right text-[#44474E]">{Number(b.strikeRate || 0).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#E3E2E5] bg-[#F5F3F6] px-4 py-2.5 text-xs text-[#44474E]">
        <span>
          <strong>Extras:</strong> <span className="tnum font-semibold text-[#1B1B1E]">{extras.total || 0}</span> (wd {extras.wide || 0}, nb {extras.noBall || 0}, b {extras.bye || 0}, lb {extras.legBye || 0}, p {extras.penalty || 0})
        </span>
        <span className="tnum font-bold text-[#0F2544]">Total: {innings.totalRuns}/{innings.wickets}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E3E2E5] bg-[#F5F3F6] text-xs font-semibold text-[#44474E]">
            <tr>
              <th className="px-4 py-2.5">Bowler</th>
              <th className="px-3 py-2.5 text-right">O</th>
              <th className="px-3 py-2.5 text-right">M</th>
              <th className="px-3 py-2.5 text-right">R</th>
              <th className="px-3 py-2.5 text-right">W</th>
              <th className="px-4 py-2.5 text-right">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E2E5]">
            {(sc.bowling || []).map((bw) => (
              <tr key={bw.playerId} className="hover:bg-[#FBF9FC]">
                <td className="px-4 py-2.5 font-semibold text-[#0F2544]">
                  <Link to={`/players/${bw.playerId}`} className="hover:underline">{bw.name}</Link>
                </td>
                <td className="tnum px-3 py-2.5 text-right">{bw.overs}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{bw.maidens}</td>
                <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{bw.runsConceded}</td>
                <td className="tnum px-3 py-2.5 text-right font-bold text-[#BE123C]">{bw.wickets}</td>
                <td className="tnum px-4 py-2.5 text-right text-[#44474E]">{Number(bw.economy || 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sc.fallOfWickets?.length > 0 && (
        <div className="border-t border-[#E3E2E5] px-4 py-3 text-xs text-[#44474E]">
          <strong className="text-[#1B1B1E]">Fall of wickets: </strong>
          {sc.fallOfWickets.map((f) => `${f.wicketNumber}-${f.runs} (${f.playerName}, ${f.overs} ov)`).join(' · ')}
        </div>
      )}
    </div>
  );
}
