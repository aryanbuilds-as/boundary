import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ChevronRight } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { formatDateTime } from '../../utils/format.js';

export function MatchCard({ match, linkTo }) {
  const teamA = match.teamAId || {};
  const teamB = match.teamBId || {};
  const scoreA = match.summary?.teamAScore || { runs: 0, wickets: 0, overs: '0.0' };
  const scoreB = match.summary?.teamBScore || { runs: 0, wickets: 0, overs: '0.0' };
  const target = linkTo || `/matches/${match._id}`;

  return (
    <Link
      to={target}
      className="group block rounded-2xl border border-[#E5D8C6] bg-white p-4 shadow-sm transition-all duration-150 hover:border-[#6B1253]/50 hover:shadow-md"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[#44474E]">
            {match.tournamentId?.name || 'Single Match'} · {match.format || 'CUSTOM'}
          </p>
        </div>
        <StatusBadge status={match.status} />
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: teamA.primaryColor || '#2A1742' }}
            >
              {teamA.shortName || 'TA'}
            </span>
            <span className="truncate text-sm font-semibold text-[#211B10]">{teamA.name || 'Team A'}</span>
          </div>
          {match.status !== 'SCHEDULED' && (
            <span className="tnum text-base font-bold text-[#2A1742] shrink-0">
              {scoreA.runs}/{scoreA.wickets} <span className="text-xs font-normal text-[#44474E]">({scoreA.overs} ov)</span>
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: teamB.primaryColor || '#006C4A' }}
            >
              {teamB.shortName || 'TB'}
            </span>
            <span className="truncate text-sm font-semibold text-[#211B10]">{teamB.name || 'Team B'}</span>
          </div>
          {match.status !== 'SCHEDULED' && (
            <span className="tnum text-base font-bold text-[#2A1742] shrink-0">
              {scoreB.runs}/{scoreB.wickets} <span className="text-xs font-normal text-[#44474E]">({scoreB.overs} ov)</span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EDE2D3] pt-2.5 text-xs text-[#44474E]">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          {match.result?.summary ? (
            <span className="font-semibold text-[#006C4A] truncate">{match.result.summary}</span>
          ) : match.targetRuns && match.status === 'LIVE' ? (
            <span className="tnum font-semibold text-[#B02D21]">Target {match.targetRuns} · Need {match.summary?.runsNeeded ?? '-'}</span>
          ) : (
            <>
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{match.venue || formatDateTime(match.scheduledAt)}</span>
            </>
          )}
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-[#74777E] group-hover:text-[#2A1742]" />
      </div>
    </Link>
  );
}
